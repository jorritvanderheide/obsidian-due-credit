// Citations shown the way they read, in your citation style: [[jacobs2024]] as
// (Jacobs, 2024), in Live Preview and Reading view. Drawn over the link and
// written into no file, so the note keeps its links and an export reads them
// as it always did. In Live Preview the link comes back as written once the
// cursor is on it, the way Obsidian shows a link's brackets.
//
// Wiring only. Which links there are is `noteLinks`, what each shows comes
// from pandoc (`CitationRenderer`), and which rendered link in Reading view is
// which is `matchDrawn`.
import { editorInfoField, editorLivePreviewField, Keymap, setTooltip, type HoverParent, type MarkdownPostProcessorContext } from 'obsidian';
import { Prec, StateEffect, type Text } from '@codemirror/state';
import { Decoration, ViewPlugin, WidgetType, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view';
import { footnoteNumbers, lineStarts, listNumbers, matchDrawn, noteLinks, silentHint, underCursor, type Footnotes, type NoteLink, type OwnFootnote, type Shown } from '../core/citation-text';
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

/**
 * Put a citation's words in `el`, or the grey mark for one with none. A
 * citation under a footnote style is drawn as its number instead, by the
 * caller; one in a footnote of yours has no number, and shows its words here.
 */
function drawShown(el: HTMLElement, shown: Shown, renderer: CitationRenderer): void {
	el.empty();
	el.setText(shown.text === '' ? SILENT : shown.text);
	if (shown.text !== '') return;
	el.addClass('due-credit-silent');
	setTooltip(el, silentHint(shown.key, renderer.work(shown.key)));
}

class Citation extends WidgetType {
	constructor(
		private readonly host: Context,
		private readonly renderer: CitationRenderer,
		private readonly shown: Shown,
		private readonly number: number | null,
		private readonly target: string,
		private readonly source: string,
		private readonly hoverParent: HoverParent | null,
	) {
		super();
	}

	eq(other: Citation): boolean {
		return other.shown.text === this.shown.text && other.shown.key === this.shown.key && other.number === this.number && other.target === this.target && other.source === this.source;
	}

	// Obsidian's own classes for a link in Live Preview, so it looks like one.
	// Under a footnote style, those of a footnote of yours, `[3]`, with the
	// export's number, and the footnote on hover.
	toDOM(): HTMLElement {
		let el: HTMLElement;
		if (this.shown.footnote && this.number !== null) {
			el = createSpan({ cls: `${FOOTREF} due-credit-citation`, text: `[${this.number}]` });
			setTooltip(el, this.shown.text);
		} else {
			el = createSpan({ cls: 'cm-hmd-internal-link due-credit-citation' });
			drawShown(el.createSpan({ cls: 'cm-underline' }), this.shown, this.renderer);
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

/** Obsidian's classes for a footnote reference in Live Preview, `[^1]`. */
const FOOTREF = 'cm-footref cm-hmd-barelink';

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
			/** The words each link showed at the last full read, by how it's written, for while typing. */
			private lastShown = new Map<string, Shown | null>();
			/** Each link's footnote number, the same length as `links`, and the text and footnotes they were counted for. */
			private numbers: (number | null)[] = [];
			private numbered: { doc: Text; footnotes: string } | null = null;
			/** Where the note refers to footnotes of yours as `[^id]`, with their export numbers, under a footnote style. */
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
					// A link the edit touched is gone until the next read; the others move with the text.
					const kept = this.links.map((link, i) => ({ link, i })).filter(({ link }) => !update.changes.touchesRange(link.from, link.to));
					this.links = kept.map(({ link }) => ({ ...link, from: update.changes.mapPos(link.from, 1), to: update.changes.mapPos(link.to, -1) }));
					this.written = kept.map(({ i }) => this.written[i] ?? '');
					this.numbers = kept.map(({ i }) => this.numbers[i] ?? null);
					this.own = this.own
						.filter((ref) => !update.changes.touchesRange(ref.from, ref.to))
						.map((ref) => ({ ...ref, from: update.changes.mapPos(ref.from, 1), to: update.changes.mapPos(ref.to, -1) }));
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

			private path(): string {
				return this.view.state.field(editorInfoField, false)?.file?.path ?? '';
			}

			private draw(): DecorationSet {
				const state = this.view.state;
				const path = this.path();
				// Not in the editor of a table's cell, which holds only part of the note.
				if (!host.settings.showCitations || path === '' || this.view.dom.closest('.cm-table-widget') !== null) return Decoration.none;
				// While a rescan is due, the list has gaps where links were edited: its words wait for it.
				const shown = this.rescan === null ? renderer.shown(path, this.written) : null;
				if (shown !== null) this.count(shown);
				if (!state.field(editorLivePreviewField, false)) return this.source(shown);
				const info = state.field(editorInfoField, false) ?? null;
				const drawn = [];
				for (const [i, link] of this.links.entries()) {
					if (underCursor(state.selection.ranges, link)) continue;
					// A Markdown link can run over two lines, and an editor's plugin may
					// not hide a line break: it stays as written.
					if (state.sliceDoc(link.from, link.to).includes('\n')) continue;
					const cited = shown === null ? this.lastShown.get(this.written[i] ?? '') : shown[i];
					if (cited === null || cited === undefined) continue;
					drawn.push(Decoration.replace({ widget: new Citation(host, renderer, cited, this.numbers[i] ?? null, link.target, path, info) }).range(link.from, link.to));
				}
				for (const ref of this.own) {
					if (!underCursor(state.selection.ranges, ref)) drawn.push(Decoration.replace({ widget: new FootnoteNumber(ref.number) }).range(ref.from, ref.to));
				}
				if (shown !== null) this.lastShown = new Map(this.written.map((text, i) => [text, shown[i] ?? null]));
				return Decoration.set(drawn, true);
			}

			/**
			 * Source mode shows every link as written. A citation that's a footnote
			 * gets the look of Obsidian's `[^1]` there, raised and grey, so a
			 * footnote reads as one whichever way it's written.
			 */
			private source(shown: readonly (Shown | null)[] | null): DecorationSet {
				const marks = [];
				for (const [i, link] of this.links.entries()) {
					const cited = shown === null ? this.lastShown.get(this.written[i] ?? '') : shown[i];
					if (cited?.footnote && this.numbers[i] != null) marks.push(Decoration.mark({ class: 'due-credit-source-footnote' }).range(link.from, link.to));
				}
				if (shown !== null) this.lastShown = new Map(this.written.map((text, i) => [text, shown[i] ?? null]));
				return Decoration.set(marks, true);
			}

			/** The footnote numbers, counted again only when the text or which links are footnotes changed: a long note takes a while. */
			private count(shown: readonly (Shown | null)[]): void {
				const doc = this.view.state.doc;
				const footnotes = shown.map((cited) => (cited?.footnote ? '1' : '0')).join('');
				if (!footnotes.includes('1')) {
					this.numbers = [];
					this.own = [];
					this.numbered = null;
					return;
				}
				if (this.numbered?.doc === doc && this.numbered.footnotes === footnotes) return;
				const counted = footnoteNumbers(doc.toString(), this.links, shown.map((cited) => cited?.footnote ?? false));
				this.numbers = counted.links;
				// Not one written in place, `^[…]`: drawn as a number, its words would be hidden.
				this.own = counted.own.filter((ref) => ref.id !== null);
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
function asFootnote(anchor: HTMLAnchorElement, number: number, text: string): void {
	const sup = createEl('sup', { cls: 'footnote-ref' });
	anchor.replaceWith(sup);
	sup.appendChild(anchor);
	anchor.setText(`[${number}]`);
	setTooltip(anchor, text);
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

	/** The note's links, what each shows, and its footnote numbers, or null for numbers under a style without footnotes. */
	const note = async (path: string, text: string) => {
		// This note's own read, kept through the wait while another note draws.
		const read = readOf(path, text);
		const shown = await renderer.shownWhenReady(path, read.written);
		const footnotes = shown.map((cited) => (cited?.footnote ? '1' : '0')).join('');
		if (read.counted?.footnotes !== footnotes) {
			read.counted = { footnotes, numbers: footnotes.includes('1') ? footnoteNumbers(text, read.links, shown.map((cited) => cited?.footnote ?? false)) : null };
		}
		return { links: read.links, shown, numbers: read.counted.numbers, starts: read.starts };
	};

	return async (el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void> => {
		if (!host.settings.showCitations) return;
		const section = ctx.getSectionInfo(el);

		// The list of footnotes at the end, numbered from the note: its own text,
		// or the note as its sections were read, when the list comes without.
		const list = el.matches('.footnotes') ? el : el.querySelector<HTMLElement>('.footnotes');
		const whole = section?.text ?? reads.get(ctx.sourcePath)?.text ?? null;
		if (list !== null && whole !== null) {
			const { numbers } = await note(ctx.sourcePath, whole);
			const items = Array.from(list.querySelectorAll<HTMLLIElement>(':scope > ol > li'));
			const listed = numbers === null ? [] : listNumbers(numbers.own);
			if (listed.length > 0 && items.length === listed.length) {
				items.forEach((item, i) => {
					item.value = listed[i] ?? item.value;
				});
			}
		}

		// Not a link inside a note embedded here: it's that note's, and no link of this one.
		const anchors = Array.from(el.querySelectorAll<HTMLAnchorElement>('a.internal-link')).filter((anchor) => anchor.closest('.internal-embed, .markdown-embed') === null);
		const refs = Array.from(el.querySelectorAll<HTMLElement>('sup.footnote-ref'));
		// Without the section, as in an embedded note, which link is which would be a guess.
		if ((anchors.length === 0 && refs.length === 0) || section === null) return;

		const text = section.text;
		const { links, shown, numbers, starts } = await note(ctx.sourcePath, text);
		const start = starts[section.lineStart] ?? text.length;
		const end = starts[section.lineEnd + 1] ?? text.length;
		const within = (mark: { from: number; to: number }) => mark.from >= start && mark.to <= end;
		const inSection = links.map((link, i) => ({ link, i })).filter(({ link }) => within(link));

		const matched = matchDrawn(
			anchors.map((anchor) => anchor.getAttribute('data-href') ?? ''),
			inSection.map(({ link }) => link),
		);
		anchors.forEach((anchor, a) => {
			const at = matched[a] ?? -1;
			const i = at === -1 ? -1 : inSection[at]!.i;
			const cited = i === -1 ? null : shown[i];
			if (cited === null || cited === undefined) return;
			const number = numbers?.links[i] ?? null;
			if (cited.footnote && number !== null) asFootnote(anchor, number, cited.text);
			else drawShown(anchor, cited, renderer);
		});

		// Your footnotes, in the order Obsidian drew them, when it drew as many as the note has here.
		const own = numbers === null ? [] : numbers.own.filter(within);
		if (own.length === 0 || own.length !== refs.length) return;
		refs.forEach((ref, i) => {
			const link = ref.querySelector('a') ?? ref;
			link.setText((link.textContent ?? '').replace(/\d+/, String(own[i]?.number ?? '')));
		});
	};
}
