// Citations shown the way they read, in your citation style: [[jacobs2024]] as
// (Jacobs, 2024), in Live Preview and Reading view. Drawn over the link and
// written into no file, so the note keeps its links and an export reads them
// as it always did. In Live Preview the link comes back as written once the
// cursor is on it, the way Obsidian shows a link's brackets.
//
// Wiring only. Which links there are is `noteLinks`, what each shows comes
// from pandoc (`CitationRenderer`), and what goes where is `livePlan`,
// `sourcePlan`, `readingPlan` and `listPlan`, all in `core/citation-text.ts`.
import { editorInfoField, editorLivePreviewField, Keymap, setTooltip, type HoverParent, type MarkdownPostProcessorContext } from 'obsidian';
import { Prec, StateEffect, type Text } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { asInTable, blockLines, footnoteKey, footnotesFor, lineStarts, linesAt, listPlan, livePlan, noteLinks, numbersInPart, readingPlan, tableCell, renumbered, silentHint, sourcePlan, throughEdit, type Footnotes, type Look, type NoteLink, type OwnFootnote, type Shown } from '../core/citation-text';
import type { CitationRenderer } from '../commands/render-citations';
import type { Context } from '../context';

/** Draw again without the text having changed. */
const redraw = StateEffect.define<null>();

/**
 * How long typing has to stop before the note is read for its links again, in
 * milliseconds. Reading a long chapter takes a while, so while you type the
 * links it had move with the text, and a link being typed waits.
 */
const RESCAN = 300;

/**
 * What a citation the style prints nothing for shows, in grey: there's a
 * citation here, and it has no words. Hovering says which paper it is. The
 * space doesn't break, so a line never ends between the two brackets.
 */
const SILENT = '(\u00A0)';

/** The class of the `sup.footnote-ref` around a citation drawn as a footnote, which isn't one of yours. */
const CITED = 'due-credit-footnote';

/** Obsidian's classes for a footnote reference in Live Preview, `[^1]`. */
const FOOTREF = 'cm-footref cm-hmd-barelink';

/** Put a citation's words in `el`, or the grey mark for one with none. A footnote's number each view draws its own way. */
function drawWords(el: HTMLElement, look: Exclude<Look, { kind: 'footnote' }>, renderer: CitationRenderer): void {
	if (look.kind === 'words') {
		el.setText(look.text);
		el.removeClass('due-credit-silent');
		return;
	}
	el.setText(SILENT);
	el.addClass('due-credit-silent');
	setTooltip(el, silentHint(look.key, renderer.work(look.key)));
}

class Citation extends WidgetType {
	constructor(
		private readonly host: Context,
		private readonly renderer: CitationRenderer,
		private readonly look: Look,
		private readonly target: string,
		private readonly source: string,
		private readonly hoverParent: HoverParent | null,
	) {
		super();
	}

	eq(other: Citation): boolean {
		return JSON.stringify(other.look) === JSON.stringify(this.look) && other.target === this.target && other.source === this.source;
	}

	// Obsidian's own classes for a link in Live Preview, so it looks like one.
	// Under a footnote style, those of a footnote of yours, `[3]`, with the
	// export's number, and the footnote on hover.
	toDOM(): HTMLElement {
		let el: HTMLElement;
		if (this.look.kind === 'footnote') {
			el = createSpan({ cls: `${FOOTREF} due-credit-citation`, text: `[${this.look.number}]` });
			setTooltip(el, this.look.footnote);
		} else {
			el = createSpan({ cls: 'cm-hmd-internal-link due-credit-citation' });
			drawWords(el.createSpan({ cls: 'cm-underline' }), this.look, this.renderer);
		}
		const workspace = this.host.app.workspace;
		el.addEventListener('click', (event) => {
			event.preventDefault();
			void workspace.openLinkText(this.target, this.source, Keymap.isModEvent(event));
		});
		el.addEventListener('mouseover', (event) => {
			workspace.trigger('hover-link', { event, source: 'editor', hoverParent: this.hoverParent, targetEl: el, linktext: this.target, sourcePath: this.source });
		});
		return el;
	}

	// A click opens the paper, as it does on a link, and doesn't put the cursor in it.
	ignoreEvent(): boolean {
		return true;
	}
}

/**
 * A footnote of yours in Live Preview under a footnote style, `[^note]`,
 * drawn as `[2]` with the number an export gives it, the way a citation's is.
 * A click puts the cursor in it, which shows it as written.
 */
class FootnoteNumber extends WidgetType {
	constructor(private readonly number: number) {
		super();
	}

	eq(other: FootnoteNumber): boolean {
		return other.number === this.number;
	}

	toDOM(): HTMLElement {
		return createSpan({ cls: FOOTREF, text: `[${this.number}]` });
	}

	ignoreEvent(): boolean {
		return false;
	}
}

/** The editor extension, registered once for every markdown editor. */
export function shownCitations(host: Context, renderer: CitationRenderer) {
	const plugin = ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			private links: NoteLink[];
			/** Each link as written, the same length as `links`. */
			private written: string[];
			private rescan: number | null = null;
			/** Each link's footnote number, the same length as `links`, and the text and footnotes they were counted for. */
			private numbers: (number | null)[] = [];
			private numbered: { doc: Text; footnotes: string } | null = null;
			/** Where the note refers to footnotes of yours, with their export numbers, under a footnote style. */
			private own: OwnFootnote[] = [];
			private readonly stop: () => void;

			constructor(private readonly view: EditorView) {
				this.links = noteLinks(view.state.doc.toString());
				this.written = this.links.map((link) => view.state.doc.sliceString(link.from, link.to));
				this.decorations = this.draw();
				this.stop = renderer.listen((path) => {
					if (path === null || path === this.path()) this.view.dispatch({ effects: redraw.of(null) });
				});
			}

			update(update: ViewUpdate): void {
				if (update.docChanged) {
					const touches = (from: number, to: number) => update.changes.touchesRange(from, to) !== false;
					const map = (position: number, side: -1 | 1) => update.changes.mapPos(position, side);
					const links = throughEdit(this.links, touches, map);
					this.links = links.marks;
					this.written = links.kept.map((i) => this.written[i] ?? '');
					this.numbers = links.kept.map((i) => this.numbers[i] ?? null);
					this.own = throughEdit(this.own, touches, map).marks;
					if (this.rescan !== null) window.clearTimeout(this.rescan);
					this.rescan = window.setTimeout(() => {
						this.rescan = null;
						const doc = this.view.state.doc;
						this.links = noteLinks(doc.toString());
						this.written = this.links.map((link) => doc.sliceString(link.from, link.to));
						this.view.dispatch({ effects: redraw.of(null) });
					}, RESCAN);
				}
				const asked = update.transactions.some((tr) => tr.effects.some((effect) => effect.is(redraw)));
				const mode = update.startState.field(editorLivePreviewField, false) !== update.state.field(editorLivePreviewField, false);
				if (update.docChanged || update.selectionSet || asked || mode) this.decorations = this.draw();
			}

			destroy(): void {
				this.stop();
				if (this.rescan !== null) window.clearTimeout(this.rescan);
			}

			/** The editor of the note around this one, when this is a table cell being edited, which holds only the cell. */
			private outer(): EditorView | null {
				const outer = this.view.dom.parentElement?.closest<HTMLElement>('.cm-editor') ?? null;
				return outer === null ? null : EditorView.findFromDOM(outer);
			}

			private path(): string {
				const state = this.outer()?.state ?? this.view.state;
				return state.field(editorInfoField, false)?.file?.path ?? '';
			}

			private draw(): DecorationSet {
				const state = this.view.state;
				const path = this.path();
				if (!host.settings.showCitations || path === '') return Decoration.none;
				const outer = this.outer();
				if (outer !== null) return this.drawInCell(outer, path);
				// While a rescan is due, the links have gaps where they were edited:
				// they show what they showed, and pandoc waits for the rescan.
				const typing = this.rescan !== null;
				const shown = typing ? renderer.peek(path, this.written) : renderer.shown(path, this.written);
				if (!typing) this.count(shown);
				if (!state.field(editorLivePreviewField, false)) {
					return Decoration.set(
						sourcePlan(shown, this.numbers).map((i) => Decoration.mark({ class: 'due-credit-source-footnote' }).range(this.links[i]!.from, this.links[i]!.to)),
						true,
					);
				}
				const info = state.field(editorInfoField, false) ?? null;
				const plan = livePlan(this.links, shown, this.numbers, this.own, state.selection.ranges, (from, to) => state.sliceDoc(from, to));
				const drawn = plan.citations.map(({ link, look }) => {
					const { from, to, target } = this.links[link]!;
					return Decoration.replace({ widget: new Citation(host, renderer, look, target, path, info) }).range(from, to);
				});
				for (const ref of plan.footnotes) drawn.push(Decoration.replace({ widget: new FootnoteNumber(ref.number) }).range(ref.from, ref.to));
				return Decoration.set(drawn, true);
			}

			/**
			 * A table cell being edited, in an editor of its own that holds only the
			 * cell. It shows what the note's editor has for these links, and asks
			 * pandoc nothing: the note's editor does. A footnote gets the number of
			 * the same link in the note's cell.
			 */
			private drawInCell(outer: EditorView, path: string): DecorationSet {
				const state = this.view.state;
				if (!outer.state.field(editorLivePreviewField, false)) return Decoration.none;
				// The cell's editor writes a link's label pipe as `|`, the note as `\|`.
				const raw = renderer.peek(path, this.written);
				const shown = renderer.peek(path, this.written.map(asInTable)).map((cited, i) => cited ?? raw[i] ?? null);
				const numbers = shown.some((cited) => cited?.footnote) ? this.numbersFromNote(outer, path) : [];
				const info = outer.state.field(editorInfoField, false) ?? null;
				const plan = livePlan(this.links, shown, numbers, [], state.selection.ranges, (from, to) => state.sliceDoc(from, to));
				return Decoration.set(
					plan.citations.map(({ link, look }) => {
						const { from, to, target } = this.links[link]!;
						return Decoration.replace({ widget: new Citation(host, renderer, look, target.replace(/\\$/, ''), path, info) }).range(from, to);
					}),
					true,
				);
			}

			/** The footnote numbers of this cell's links, from the note's editor around it. */
			private numbersFromNote(outer: EditorView, path: string): (number | null)[] {
				const none = this.links.map(() => null);
				const cell = this.view.dom.closest<HTMLTableCellElement>('td, th');
				const table = this.view.dom.closest<HTMLElement>('.cm-table-widget');
				const row = cell?.parentElement;
				if (cell === null || table === null || !(row instanceof HTMLTableRowElement)) return none;
				let tableFrom: number;
				try {
					tableFrom = outer.posAtDOM(table);
				} catch {
					return none;
				}
				const text = outer.state.doc.toString();
				const links = noteLinks(text);
				const shown = renderer.peek(
					path,
					links.map((link) => text.slice(link.from, link.to)),
				);
				const range = tableCell(text, lineStarts(text), tableFrom, row.rowIndex, cell.cellIndex);
				const counted = footnotesFor(text, links, shown);
				return range === null || counted === null ? none : numbersInPart(links, counted.links, range, this.links.length);
			}

			/** The footnote numbers, counted again only when the text or which links are footnotes changed: a long note takes a while. */
			private count(shown: readonly (Shown | null)[]): void {
				const doc = this.view.state.doc;
				const footnotes = footnoteKey(shown);
				if (this.numbered?.doc === doc && this.numbered.footnotes === footnotes) return;
				const counted = footnotesFor(doc.toString(), this.links, shown);
				this.numbers = counted?.links ?? [];
				this.own = counted?.own ?? [];
				this.numbered = { doc, footnotes };
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);
	// Over Live Preview's own drawing of the link, which would otherwise show the key.
	return Prec.highest(plugin);
}

/**
 * A citation in Reading view under a footnote style, drawn the way Obsidian
 * draws a footnote of yours, `[3]` raised in a `sup.footnote-ref`, so the two
 * look alike. It stays the link to the paper, and hovering shows the footnote.
 */
function asFootnote(anchor: HTMLAnchorElement, number: number, footnote: string): void {
	// Drawn again, as a table or callout in Live Preview is: wrapped once.
	if (anchor.parentElement?.matches(`sup.${CITED}`) !== true) {
		const sup = createEl('sup', { cls: `footnote-ref ${CITED}` });
		anchor.replaceWith(sup);
		sup.appendChild(anchor);
	}
	anchor.setText(`[${number}]`);
	setTooltip(anchor, footnote);
}

/**
 * Where a block Live Preview draws as it's shown, a table or a callout, is in
 * its note: the editor's text, and the block's lines, from where the editor
 * says it starts. Null when the block isn't in an editor.
 */
async function placeInEditor(el: HTMLElement): Promise<{ text: string; from: number; to: number } | null> {
	// The block is drawn before it's put in the editor: wait until it is.
	if (el.closest('.cm-editor') === null) await new Promise((resolve) => window.requestAnimationFrame(resolve));
	const editor = el.closest<HTMLElement>('.cm-editor');
	const view = editor === null ? null : EditorView.findFromDOM(editor);
	if (view === null) return null;
	const block = el.closest<HTMLElement>('.cm-embed-block, .cm-table-widget, .cm-callout') ?? el;
	let from: number;
	try {
		from = view.posAtDOM(block);
	} catch {
		return null;
	}
	const text = view.state.doc.toString();
	const starts = lineStarts(text);
	// A table draws each cell on its own: only that cell's part of the table is it.
	const cell = el.closest<HTMLTableCellElement>('td, th');
	const row = cell?.parentElement;
	if (block.matches('.cm-table-widget') && cell !== null && row instanceof HTMLTableRowElement) {
		const range = tableCell(text, starts, from, row.rowIndex, cell.cellIndex);
		return range === null ? null : { text, ...range };
	}
	const { lineStart, lineEnd } = blockLines(text, starts, from);
	return { text, ...linesAt(starts, text.length, lineStart, lineEnd) };
}

/**
 * Reading view: each link that cites shows the citation, and stays the link
 * it was, to open and hover. The note's links are rendered together, in
 * order, and the section's are matched to the links Obsidian drew. Under a
 * footnote style, your own footnotes get the export's numbers too, where the
 * note refers to them and in the list at the end, since Obsidian numbers them
 * without the citations.
 */
export function showInReading(host: Context, renderer: CitationRenderer) {
	// Obsidian asks once for each section of a note, with the whole note each
	// time: its links and footnote numbers are worked out once, for each of the
	// last few notes, since two can draw at once, as side by side.
	interface Read {
		text: string;
		links: NoteLink[];
		written: string[];
		starts: number[];
		counted?: { footnotes: string; numbers: Footnotes | null };
	}
	const reads = new Map<string, Read>();
	const readOf = (path: string, text: string): Read => {
		const known = reads.get(path);
		if (known?.text === text) return known;
		const links = noteLinks(text);
		const fresh = { text, links, written: links.map((link) => text.slice(link.from, link.to)), starts: lineStarts(text) };
		reads.delete(path);
		reads.set(path, fresh);
		if (reads.size > 4) reads.delete(reads.keys().next().value ?? path);
		return fresh;
	};

	/** The note as Reading view draws it, with what pandoc made of its links. */
	const note = async (path: string, text: string) => {
		// This note's own read, kept through the wait while another note draws.
		const read = readOf(path, text);
		const shown = await renderer.shownWhenReady(path, read.written);
		const footnotes = footnoteKey(shown);
		if (read.counted?.footnotes !== footnotes) read.counted = { footnotes, numbers: footnotesFor(text, read.links, shown) };
		return { starts: read.starts, length: text.length, links: read.links, shown, numbers: read.counted.numbers };
	};

	/** Draw the links and your footnotes in `el`, a part of the note at `path` whose text is `text`, where `range` says. */
	const drawPart = async (el: HTMLElement, path: string, text: string, range: (read: Awaited<ReturnType<typeof note>>) => { from: number; to: number }) => {
		// Not a link inside a note embedded here: it's that note's, and no link of this one.
		const anchors = Array.from(el.querySelectorAll<HTMLAnchorElement>('a.internal-link')).filter((anchor) => anchor.closest('.internal-embed, .markdown-embed') === null);
		const refs = Array.from(el.querySelectorAll<HTMLElement>(`sup.footnote-ref:not(.${CITED})`));
		if (anchors.length === 0 && refs.length === 0) return;
		const read = await note(path, text);
		const plan = readingPlan(read, {
			...range(read),
			hrefs: anchors.map((anchor) => anchor.getAttribute('data-href') ?? ''),
			refs: refs.length,
		});
		anchors.forEach((anchor, a) => {
			const look = plan.links[a] ?? null;
			if (look === null) return;
			if (look.kind === 'footnote') asFootnote(anchor, look.number, look.footnote);
			else drawWords(anchor, look, renderer);
		});
		refs.forEach((ref, i) => {
			const number = plan.refs?.[i];
			if (number === undefined) return;
			const link = ref.querySelector('a') ?? ref;
			link.setText(renumbered(link.textContent ?? '', number));
		});
	};

	// Live Preview's tables and callouts, drawn as blocks, are drawn again when
	// their note's citations change, as long as they're on screen.
	const blocks = new Set<{ el: HTMLElement; path: string }>();
	const hasLinks = (el: HTMLElement) => el.querySelector('a.internal-link, sup.footnote-ref') !== null;
	const drawBlock = async (block: { el: HTMLElement; path: string }) => {
		const place = await placeInEditor(block.el);
		if (place === null) return;
		await drawPart(block.el, block.path, place.text, () => place);
	};
	renderer.listen((path) => {
		for (const block of blocks) {
			if (!block.el.isConnected) blocks.delete(block);
			else if (path === null || path === block.path) void drawBlock(block);
		}
	});

	return async (el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void> => {
		if (!host.settings.showCitations) return;
		const section = ctx.getSectionInfo(el);

		// The list of footnotes at the end, numbered from the note: its own text,
		// or the note as its sections were read, when the list comes without.
		const list = el.matches('.footnotes') ? el : el.querySelector<HTMLElement>('.footnotes');
		const whole = section?.text ?? reads.get(ctx.sourcePath)?.text ?? null;
		if (list !== null && whole !== null) {
			const items = Array.from(list.querySelectorAll<HTMLLIElement>(':scope > ol > li'));
			const numbers = listPlan((await note(ctx.sourcePath, whole)).numbers, items.length);
			items.forEach((item, i) => {
				if (numbers !== null) item.value = numbers[i] ?? item.value;
			});
		}

		// Reading view gives a section its lines. Live Preview draws a table or a
		// callout the same way, without them: there they come from the editor,
		// and the block is drawn again when the note's citations change.
		// Without either, as in an embedded note, which link is which would be a
		// guess, and nothing is drawn.
		if (section !== null) {
			await drawPart(el, ctx.sourcePath, section.text, (read) => linesAt(read.starts, read.length, section.lineStart, section.lineEnd));
			return;
		}
		if (!hasLinks(el)) return;
		const block = { el, path: ctx.sourcePath };
		blocks.add(block);
		await drawBlock(block);
	};
}
