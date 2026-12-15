// Citations shown the way they read, in your citation style: [[jacobs2024]] as
// (Jacobs, 2024), in Live Preview and Reading view. Drawn over the link and
// written into no file, so the note keeps its links and an export reads them
// as it always did. In Live Preview the link comes back as written once the
// cursor is on it, the way Obsidian shows a link's brackets.
//
// Wiring only. Which links there are is `noteLinks`, what each shows comes
// from pandoc (`CitationRenderer`), and what goes where is `livePlan`,
// `sourcePlan`, `readingPlan` and `listPlan`, all in `core/drawing.ts`.
import { editorInfoField, editorLivePreviewField, getLinkpath, Keymap, setTooltip, type HoverParent, type MarkdownPostProcessorContext } from 'obsidian';
import { Prec, StateEffect, type Text } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { noteLinks, silentHint, writtenOf, type NoteLink, type Shown } from '../core/citation-text';
import { listPlan, livePlan, readingPlan, renumbered, sourcePlan, throughEdit, type Look } from '../core/drawing';
import { footnoteKey, footnotesFor, lineStarts, type Footnotes, type OwnFootnote } from '../core/footnotes';
import { asInTable, blockLines, cellNumbers, cursorShown, findCell, linesAt, numbersInPart, tableCell, tableRanges } from '../core/tables';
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

/** Set an element's words only when they changed, so drawing again moves nothing on the page. */
function setWords(el: HTMLElement, words: string): void {
	if (el.textContent !== words) el.setText(words);
}

/**
 * Put an element back as Obsidian drew it, before it's drawn again: a section
 * or a drawn block is drawn more than once, from the answers there are and
 * then from pandoc's, and again when a style changes, and what one drawing
 * did must not stay for the next. Its own words, and the tooltip Obsidian
 * gives a link with a label of its own, are kept on it the first time.
 */
function restore(el: HTMLElement): void {
	el.dataset.dueCreditWords ??= el.textContent ?? '';
	el.dataset.dueCreditLabel ??= el.getAttribute('aria-label') ?? '';
	const sup = el.parentElement;
	if (sup?.matches(`sup.${CITED}`) === true) sup.replaceWith(el);
	setWords(el, el.dataset.dueCreditWords);
	el.removeClass('due-credit-silent');
	if (el.dataset.dueCreditLabel === '') el.removeAttribute('aria-label');
	else el.setAttribute('aria-label', el.dataset.dueCreditLabel);
}

/** Put a citation's words in `el`, or the grey mark for one with none. A footnote's number each view draws its own way. */
function drawWords(el: HTMLElement, look: Exclude<Look, { kind: 'footnote' }>, renderer: CitationRenderer): void {
	if (look.kind === 'words') {
		setWords(el, look.text);
		el.removeClass('due-credit-silent');
		return;
	}
	setWords(el, SILENT);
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
		private readonly unresolved: boolean,
	) {
		super();
	}

	eq(other: Citation): boolean {
		return JSON.stringify(other.look) === JSON.stringify(this.look) && other.target === this.target && other.source === this.source && other.unresolved === this.unresolved;
	}

	// Obsidian's own classes for a link in Live Preview, so it looks like one.
	// Under a footnote style, those of a footnote of yours, `[3]`, with the
	// export's number, and the footnote on hover. A link to a note that isn't
	// there yet is greyed the way Obsidian greys it, as in Reading view.
	toDOM(): HTMLElement {
		let el: HTMLElement;
		if (this.look.kind === 'footnote') {
			el = createSpan({ cls: `${FOOTREF} due-credit-citation`, text: `[${this.look.number}]` });
			setTooltip(el, this.look.footnote);
		} else {
			el = createSpan({ cls: 'cm-hmd-internal-link due-credit-citation' });
			drawWords(el.createSpan({ cls: 'cm-underline' }), this.look, this.renderer);
		}
		if (this.unresolved) el.addClass('is-unresolved');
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

/** Whether a link's note isn't in the vault yet. */
function unresolved(host: Context, target: string, source: string): boolean {
	return host.app.metadataCache.getFirstLinkpathDest(getLinkpath(target), source) === null;
}

/** The editor extension, registered once for every markdown editor. */
export function shownCitations(host: Context, renderer: CitationRenderer) {
	const plugin = ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			private links: NoteLink[] = [];
			/** Each link as written, the same length as `links`. */
			private written: string[] = [];
			private rescan: number | null = null;
			/** Each link's footnote number, the same length as `links`, and the text and footnotes they were counted for. */
			private numbers: (number | null)[] = [];
			private numbered: { doc: Text; footnotes: string } | null = null;
			/** Where the note refers to footnotes of yours, with their export numbers, under a footnote style. */
			private own: OwnFootnote[] = [];
			/** Where the note's tables are, which Live Preview draws as blocks. */
			private tables: { from: number; to: number }[] = [];
			/** For a table cell's editor: its footnote numbers, and the note and cell text they were counted for. */
			private cellCount: { doc: Text; cell: string; numbers: (number | null)[] } | null = null;
			private readonly stop: () => void;
			/** Stops drawing again when the vault's links resolve, as when a paper's note is made. */
			private readonly stopResolved: () => void;

			constructor(private readonly view: EditorView) {
				this.scan();
				this.decorations = this.draw();
				this.stop = renderer.listen((path) => {
					if (path === null || path === this.path()) this.view.dispatch({ effects: redraw.of(null) });
				});
				const metadata = host.app.metadataCache;
				const resolved = metadata.on('resolved', () => this.view.dispatch({ effects: redraw.of(null) }));
				this.stopResolved = () => metadata.offref(resolved);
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
					this.tables = throughEdit(this.tables, () => false, map).marks;
					if (this.rescan !== null) window.clearTimeout(this.rescan);
					this.rescan = window.setTimeout(() => {
						this.rescan = null;
						this.scan();
						this.view.dispatch({ effects: redraw.of(null) });
					}, RESCAN);
				}
				const asked = update.transactions.some((tr) => tr.effects.some((effect) => effect.is(redraw)));
				const mode = update.startState.field(editorLivePreviewField, false) !== update.state.field(editorLivePreviewField, false);
				if (update.docChanged || update.selectionSet || asked || mode) this.decorations = this.draw();
			}

			destroy(): void {
				this.stop();
				this.stopResolved();
				if (this.rescan !== null) window.clearTimeout(this.rescan);
			}

			/** Read the note for its links and tables. */
			private scan(): void {
				const text = this.view.state.doc.toString();
				this.links = noteLinks(text);
				this.tables = tableRanges(text, lineStarts(text));
				this.written = writtenOf(text, this.links);
			}

			/** The editor of the note around this one, when this is a table cell being edited, which holds only the cell. */
			private outer(): EditorView | null {
				// Obsidian gives a cell's editor the note view's info, whose editor is the
				// note's: known as soon as the cell's editor is made, before it's on the
				// page, where it has to draw already. The note's own editor isn't known
				// to the view until it's made, so it never takes itself for another.
				const info = this.view.state.field(editorInfoField, false);
				const note = (info?.editor as { cm?: unknown } | undefined)?.cm;
				if (note instanceof EditorView) return note === this.view ? null : note;
				// Otherwise from the page, once it's on it, and only in a table.
				if (this.view.dom.closest('.cm-table-widget') === null) return null;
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
				const plan = livePlan(this.links, shown, this.numbers, this.own, state.selection.ranges, (from, to) => state.sliceDoc(from, to), { tables: this.tables });
				const drawn = plan.citations.map(({ link, look }) => {
					const { from, to, target } = this.links[link]!;
					return Decoration.replace({ widget: new Citation(host, renderer, look, target, path, info, unresolved(host, target, path)) }).range(from, to);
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
				if (shown.some((cited) => cited?.footnote)) {
					// The cell's text has changed and the note's hasn't, yet.
					const lagging = this.cellCount !== null && this.cellCount.doc === outer.state.doc && this.cellCount.cell !== state.doc.toString();
					this.numbers = cellNumbers(this.numbersFromNote(outer, path), this.numbers, this.links.length, lagging);
				} else this.numbers = [];
				const numbers = this.numbers;
				const info = outer.state.field(editorInfoField, false) ?? null;
				const plan = livePlan(this.links, shown, numbers, [], cursorShown(this.view.hasFocus, state.selection.ranges), (from, to) => state.sliceDoc(from, to), { footnotesNeedNumbers: true });
				return Decoration.set(
					plan.citations.map(({ link, look }) => {
						const { from, to } = this.links[link]!;
						const target = this.links[link]!.target.replace(/\\$/, '');
						return Decoration.replace({ widget: new Citation(host, renderer, look, target, path, info, unresolved(host, target, path)) }).range(from, to);
					}),
					true,
				);
			}

			/**
			 * The note's footnote numbers for this cell's links, counted again only
			 * when the note or the cell changed: a long note takes a while.
			 */
			private numbersFromNote(outer: EditorView, path: string): (number | null)[] {
				const cellText = this.view.state.doc.toString();
				if (this.cellCount?.doc === outer.state.doc && this.cellCount.cell === cellText) return this.cellCount.numbers;
				const text = outer.state.doc.toString();
				const links = noteLinks(text);
				const shown = renderer.peek(path, writtenOf(text, links));
				const counted = footnotesFor(text, links, shown);
				// By its row and column once it's on the page, which tells two cells
				// with the same text apart; by its text before, as when it's just made.
				const range = counted === null ? null : (this.cellByPosition(outer, text) ?? findCell(text, tableRanges(text, lineStarts(text)), cellText));
				const numbers = range === null || counted === null ? this.links.map(() => null) : numbersInPart(links, counted.links, range, this.links.length);
				this.cellCount = { doc: outer.state.doc, cell: cellText, numbers };
				return numbers;
			}

			/** Where this cell is in the note, from its row and column on the page, or null before it's there. */
			private cellByPosition(outer: EditorView, text: string): { from: number; to: number } | null {
				const cell = this.view.dom.closest<HTMLTableCellElement>('td, th');
				const table = this.view.dom.closest<HTMLElement>('.cm-table-widget');
				const row = cell?.parentElement;
				if (cell === null || table === null || !(row instanceof HTMLTableRowElement)) return null;
				try {
					return tableCell(text, lineStarts(text), outer.posAtDOM(table), row.rowIndex, cell.cellIndex);
				} catch {
					return null;
				}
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
	setWords(anchor, `[${number}]`);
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
export function showInReading(host: Context, renderer: CitationRenderer, onUnload: (cleanup: () => void) => void) {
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
		const fresh = { text, links, written: writtenOf(text, links), starts: lineStarts(text) };
		reads.delete(path);
		reads.set(path, fresh);
		if (reads.size > 4) reads.delete(reads.keys().next().value ?? path);
		return fresh;
	};

	/** The note as Reading view draws it, with what pandoc made of its links. */
	const withShown = (read: Read, text: string, shown: readonly (Shown | null)[]) => {
		const footnotes = footnoteKey(shown);
		if (read.counted?.footnotes !== footnotes) read.counted = { footnotes, numbers: footnotesFor(text, read.links, shown) };
		return { starts: read.starts, length: text.length, links: read.links, shown, numbers: read.counted.numbers };
	};
	/** The note with what the answers there are say, at once, without asking pandoc. */
	const noteNow = (path: string, text: string) => {
		const read = readOf(path, text);
		return withShown(read, text, renderer.peek(path, read.written));
	};
	/** The note once pandoc has answered for it. */
	const note = async (path: string, text: string) => {
		// This note's own read, kept through the wait while another note draws.
		const read = readOf(path, text);
		return withShown(read, text, await renderer.shownWhenReady(path, read.written));
	};

	/** Draw the links and your footnotes in `el`, a part of the note at `path` whose text is `text`, where `range` says. */
	const drawPart = async (el: HTMLElement, path: string, text: string, range: (read: ReturnType<typeof noteNow>) => { from: number; to: number }, wait = true) => {
		// Not a link inside a note embedded here: it's that note's, and no link of this one.
		const anchors = Array.from(el.querySelectorAll<HTMLAnchorElement>('a.internal-link')).filter((anchor) => anchor.closest('.internal-embed, .markdown-embed') === null);
		const refs = Array.from(el.querySelectorAll<HTMLElement>(`sup.footnote-ref:not(.${CITED})`));
		if (anchors.length === 0 && refs.length === 0) return;
		const draw = (read: ReturnType<typeof noteNow>) => {
			for (const el of [...anchors, ...refs.map((ref) => ref.querySelector<HTMLElement>('a') ?? ref)]) restore(el);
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
				setWords(link, renumbered(link.textContent ?? '', number));
			});
		};
		// At once from the answers there are, so a cell drawn again after an edit
		// shows its citations straight away, then once pandoc has answered.
		draw(noteNow(path, text));
		if (wait) draw(await note(path, text));
	};

	// Live Preview's tables and callouts, drawn as blocks, are drawn again when
	// their note's citations change. One out of view, which the editor keeps to
	// show again without drawing it anew, is drawn again when it's back in view
	// if it missed a change meanwhile. The oldest out of view go once there are
	// many.
	interface Block {
		el: HTMLElement;
		path: string;
		missed: boolean;
	}
	const blocks = new Map<HTMLElement, Block>();
	const hasLinks = (el: HTMLElement) => el.querySelector('a.internal-link, sup.footnote-ref') !== null;
	const drawBlock = async (block: Block, wait: boolean) => {
		const place = await placeInEditor(block.el);
		if (place === null) return;
		await drawPart(block.el, block.path, place.text, () => place, wait);
	};
	const inView = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			const block = blocks.get(entry.target as HTMLElement);
			if (block === undefined || !entry.isIntersecting || !block.missed) continue;
			block.missed = false;
			void drawBlock(block, false);
		}
	});
	onUnload(() => inView.disconnect());
	// Drawn again from the answers there are: the note's editor asks pandoc, once
	// typing stops.
	renderer.listen((path) => {
		for (const block of blocks.values()) {
			if (path !== null && path !== block.path) continue;
			if (block.el.isConnected) void drawBlock(block, false);
			else block.missed = true;
		}
		for (const block of blocks.values()) {
			if (blocks.size <= 200) break;
			if (block.el.isConnected) continue;
			inView.unobserve(block.el);
			blocks.delete(block.el);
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
		const block = { el, path: ctx.sourcePath, missed: false };
		blocks.set(el, block);
		inView.observe(el);
		await drawBlock(block, true);
	};
}
