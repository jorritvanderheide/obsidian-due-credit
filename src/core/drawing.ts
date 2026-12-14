// What Show citations as they read draws, and where: how a citation looks,
// which of a note's links each link Obsidian drew is, and what goes on each
// in Live Preview, source mode and Reading view. `ui/shown-citations.ts`
// only carries it out.
import type { NoteLink, Shown } from './citation-text';
import { listNumbers, type Footnotes, type OwnFootnote } from './footnotes';

/**
 * Which of a section's links each link Reading view drew is: by its target,
 * in order, or -1 for one that isn't in the section's text. `hrefs` are the
 * drawn links' targets, as Obsidian gives them in `data-href`.
 */
export function matchDrawn(hrefs: readonly string[], links: readonly NoteLink[]): number[] {
	// A target as written and as Obsidian puts it in `data-href` can differ by a
	// table cell's `\`, spaces around it, `.md` and `%20`.
	const plain = (target: string) => {
		let text = target.replace(/\\$/, '').trim();
		try {
			text = decodeURIComponent(text);
		} catch {
			// Not encoded: as it is.
		}
		return text.replace(/\.md(?=#|$)/i, '');
	};
	let next = 0;
	return hrefs.map((href) => {
		const at = links.findIndex((link, i) => i >= next && plain(link.target) === plain(href));
		if (at === -1) return -1;
		next = at + 1;
		return at;
	});
}

/** Whether the cursor or a selection touches the link, which then shows as written, to be changed. */
export function underCursor(ranges: readonly { from: number; to: number }[], link: { from: number; to: number }): boolean {
	return ranges.some((range) => range.from <= link.to && range.to >= link.from);
}

/** How a link that cites is drawn: its footnote's number under a footnote style, its words, or the grey mark for a citation its style prints nothing for. */
export type Look = { kind: 'footnote'; number: number; footnote: string } | { kind: 'words'; text: string } | { kind: 'silent'; key: string };

/**
 * How a link that cites is drawn, in Live Preview and Reading view alike. A
 * footnote without a number, one inside a footnote of yours, shows its words.
 */
export function look(shown: Shown, number: number | null): Look {
	if (shown.footnote && number !== null) return { kind: 'footnote', number, footnote: shown.text };
	return shown.text === '' ? { kind: 'silent', key: shown.key } : { kind: 'words', text: shown.text };
}

/** A note as Reading view draws it: its text's line starts, its links, what each shows, and its footnote numbers. */
export interface ReadNote {
	starts: readonly number[];
	length: number;
	links: readonly NoteLink[];
	shown: readonly (Shown | null)[];
	numbers: Footnotes | null;
}

/** What Obsidian drew for a part of the note, a section in Reading view or a block or table cell in Live Preview: where it is in the note, each link's `data-href`, and how many footnote references of yours. */
export interface DrawnSection {
	from: number;
	to: number;
	hrefs: readonly string[];
	refs: number;
}

/**
 * What to put on each element Obsidian drew for a section in Reading view:
 * for each link, how it's drawn, or null to leave it; and for your footnote
 * references, the export's numbers, or null to leave them, when Obsidian drew
 * another number of them than the section has, since which is which would be
 * a guess.
 */
export function readingPlan(note: ReadNote, section: DrawnSection): { links: (Look | null)[]; refs: number[] | null } {
	const within = (mark: { from: number; to: number }) => mark.from >= section.from && mark.to <= section.to;
	const inSection = note.links.map((link, i) => ({ link, i })).filter(({ link }) => within(link));
	const matched = matchDrawn(
		section.hrefs,
		inSection.map(({ link }) => link),
	);
	const links = matched.map((at) => {
		const i = at === -1 ? -1 : (inSection[at]?.i ?? -1);
		const cited = i === -1 ? null : (note.shown[i] ?? null);
		return cited === null ? null : look(cited, note.numbers?.links[i] ?? null);
	});
	const own = note.numbers === null ? [] : note.numbers.own.filter(within);
	const refs = own.length === 0 || own.length !== section.refs ? null : own.map((ref) => ref.number);
	return { links, refs };
}

/** The numbers for the items of Obsidian's list of footnotes, or null to leave them, when it holds another number of items than the note has footnotes. */
export function listPlan(numbers: Footnotes | null, items: number): number[] | null {
	const listed = numbers === null ? [] : listNumbers(numbers.own);
	return listed.length > 0 && listed.length === items ? listed : null;
}

/** A footnote reference's words with its number replaced: `[2]` becomes `[3]`, whatever brackets Obsidian draws around it. */
export function renumbered(words: string, number: number): string {
	return words.replace(/\d+/, String(number));
}

/**
 * Places in the text after an edit: the ones the edit touched are gone, until
 * the text is read again, and the others move with the text. `touches` and
 * `map` are the edit's, as CodeMirror gives them. Also which of the old ones
 * each kept place was, so what's known about it can come along.
 */
export function throughEdit<T extends { from: number; to: number }>(marks: readonly T[], touches: (from: number, to: number) => boolean, map: (position: number, side: -1 | 1) => number): { marks: T[]; kept: number[] } {
	const kept = marks.map((_, i) => i).filter((i) => !touches(marks[i]!.from, marks[i]!.to));
	return { marks: kept.map((i) => ({ ...marks[i]!, from: map(marks[i]!.from, 1), to: map(marks[i]!.to, -1) })), kept };
}

/**
 * What Live Preview draws: each link that cites, as it looks, and under a
 * footnote style each `[^id]` of yours as its export number. Not one the
 * cursor or a selection touches, which shows as written, and not a link over
 * two lines, since an editor's plugin may not hide a line break. A footnote
 * written in place, `^[…]`, isn't drawn: as a number its words would be hidden.
 */
export function livePlan(
	links: readonly NoteLink[],
	shown: readonly (Shown | null | undefined)[],
	numbers: readonly (number | null)[],
	own: readonly OwnFootnote[],
	selection: readonly { from: number; to: number }[],
	textOf: (from: number, to: number) => string,
	options: { tables?: readonly { from: number; to: number }[]; footnotesNeedNumbers?: boolean } = {},
): { citations: { link: number; look: Look }[]; footnotes: OwnFootnote[] } {
	// A table is a drawn block in Live Preview, which draws its own citations,
	// and a cell being edited its own editor: the note's editor never shows a
	// table's lines, and has nothing to draw there.
	const tables = options.tables ?? [];
	const inTable = (mark: { from: number; to: number }) => tables.some((table) => mark.from >= table.from && mark.to <= table.to);
	const citations: { link: number; look: Look }[] = [];
	links.forEach((link, i) => {
		const cited = shown[i];
		if (cited === null || cited === undefined || inTable(link) || underCursor(selection, link) || textOf(link.from, link.to).includes('\n')) return;
		// A table cell's editor can't always tell a footnote's number, as while
		// you type before the note has your change: the link stays as written,
		// rather than the whole footnote in the cell.
		if (options.footnotesNeedNumbers && cited.footnote && (numbers[i] ?? null) === null) return;
		citations.push({ link: i, look: look(cited, numbers[i] ?? null) });
	});
	const footnotes = own.filter((ref) => ref.id !== null && !inTable(ref) && !underCursor(selection, ref));
	return { citations, footnotes };
}

/** Which links source mode gives the look of a footnote reference: a citation that is a footnote with a number. */
export function sourcePlan(shown: readonly (Shown | null | undefined)[], numbers: readonly (number | null)[]): number[] {
	return shown.map((_, i) => i).filter((i) => shown[i]?.footnote === true && numbers[i] != null);
}
