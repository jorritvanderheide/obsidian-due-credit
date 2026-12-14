// The footnote numbers an export gives a note under a footnote style, read
// again here to show them in the note: each citation's, and those of your
// own footnotes. Only what the note shows depends on them, never an export.
// They repeat how the filter puts citations together and how
// `after-citeproc.lua` joins footnotes, which `docs/architecture.md` names
// under "A rule that is written twice".
import { proseOnly, type NoteLink, type Shown } from './citation-text';

/** A footnote of yours, or a citation's, where it sits in the note. */
interface Mark {
	from: number;
	to: number;
	/** The link it is, for a citation's. */
	link: number | null;
	/** Your footnote's id, `1` for `[^1]`, or null for `^[…]` and a citation's. */
	id: string | null;
}

/** A footnote of yours where the note refers to it, `[^1]` or `^[…]`, and the number an export gives it. */
export interface OwnFootnote {
	from: number;
	to: number;
	/** Its id, `1` for `[^1]`, or null for one written in place, `^[…]`. */
	id: string | null;
	number: number;
}

/** The footnote numbers of a note under a footnote style: each link's, and those of your own footnotes. */
export interface Footnotes {
	/** Each link's number, or null for one that has none. */
	links: (number | null)[];
	/** Each place the note refers to a footnote of yours, in order. */
	own: OwnFootnote[];
}

/** Spaces, line breaks and at most one `;`, and no blank line: what the filter lets stand between citations it puts together. */
function neighbours(written: string): boolean {
	// In a quote or a callout each line starts with `>`, which is no part of the text.
	const between = written.replace(/\n[ \t]*(?:>[ \t]?)*/g, '\n');
	return /^[ \t\r\n;]*$/.test(between) && (between.match(/;/g)?.length ?? 0) <= 1 && !/\n[ \t]*\r?\n/.test(between);
}

/** A footnote's id as pandoc matches a reference to its definition: without regard to capitals. */
const FOOTNOTE = /\[\^([^\]\n]+)\](?!:)/;
const DEFINITION = /^\[\^([^\]\n]+)\]:/;

/** Where each line starts, for finding a place's line: also how Reading view finds a section in its note. */
export function lineStarts(text: string): number[] {
	const starts = [0];
	for (let at = text.indexOf('\n'); at !== -1; at = text.indexOf('\n', at + 1)) starts.push(at + 1);
	return starts;
}

/** The line `offset` is on, from `lineStarts`. */
export function lineAt(starts: readonly number[], offset: number): number {
	let low = 0;
	let high = starts.length - 1;
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if ((starts[middle] ?? 0) <= offset) low = middle;
		else high = middle - 1;
	}
	return low;
}

/** Where a footnote written in place, `^[…]`, that starts at `from` ends: past its closing bracket, or at a blank line when nothing closes it. */
function inlineEnd(prose: string, from: number): number {
	let depth = 0;
	for (let i = from + 1; i < prose.length; i++) {
		const c = prose[i];
		if (c === '[') depth++;
		else if (c === ']' && --depth === 0) return i + 1;
		else if (c === '\n' && /^\n[ \t]*\r?\n/.test(prose.slice(i))) return i;
	}
	return prose.length;
}

/** The marks citeproc moves a citation's footnote past, `a claim [[a]].` putting the footnote after the stop: not an ellipsis. */
const MOVED = /^[.,;:!?](?!\.\.)/;

/** Nothing, or one mark citeproc moves past: what lets a citation's footnote and one of yours after it become one. */
const TOUCHING = /^(?:[.,;:!?…]|\.\.\.)?$/;

/**
 * Where your footnotes' text is: from a line that starts with `[^id]:` to the
 * end of what belongs to it, its indented lines and the lines that run on
 * from it.
 */
function definitions(lines: readonly string[]): boolean[] {
	const inside = lines.map(() => false);
	for (let i = 0; i < lines.length; i++) {
		if (!DEFINITION.test(lines[i] ?? '')) continue;
		inside[i] = true;
		let j = i + 1;
		for (; j < lines.length; j++) {
			const line = lines[j] ?? '';
			const blank = line.trim() === '';
			if (DEFINITION.test(line)) break;
			if (blank || /^[ \t]/.test(line) || (lines[j - 1] ?? '').trim() !== '') inside[j] = true;
			else break;
		}
		// Blank lines at the end belong to whatever comes next.
		for (let k = j - 1; k > i && (lines[k] ?? '').trim() === ''; k--) inside[k] = false;
		i = j - 1;
	}
	return inside;
}

/**
 * The footnote numbers an export gives a note under a footnote style: each
 * link's, and each place the note refers to a footnote of yours. A link has
 * none when it doesn't cite, or isn't a footnote, or is inside a footnote of
 * yours, where it's part of that footnote's words.
 *
 * Numbered the way an export numbers them: your footnotes, `[^id]` and
 * `^[…]`, and the citations' footnotes, in order. Citations the filter puts
 * together, `[[a]]; [[b]]`, have one number between them, and a citation's
 * footnote next to yours shares it, as `after-citeproc.lua` joins them:
 * `a claim [[a]].[^1]` and `a claim [[a]][^1].` have one footnote, and so does
 * `a claim[^1][[a]] holds`. But `a claim[^1][[a]].` has two, since citeproc
 * moves the citation's footnote past the stop. A reference to a footnote
 * with no definition is only words, and isn't counted. Nor is a citation
 * written as pandoc's own `[@key]`.
 *
 * `links` are `noteLinks` of `text`, and `footnotes` says for each whether
 * pandoc made it a footnote.
 */
export function footnoteNumbers(text: string, links: readonly NoteLink[], footnotes: readonly boolean[]): Footnotes {
	// The text as only footnotes read it: what an export leaves out and every
	// link blanked, so nothing in them looks like a footnote.
	const chars = proseOnly(text).split('');
	for (const link of links) chars.fill('\u0000', link.from, link.to);
	const masked = chars.join('');

	const inside = definitions(masked.split('\n'));
	const starts = lineStarts(masked);
	const inDefinition = (offset: number) => inside[lineAt(starts, offset)] === true;
	// A reference to a footnote that isn't defined stays as its words, in an export as in Obsidian.
	const defined = new Set<string>();
	for (const line of masked.split('\n')) {
		const id = DEFINITION.exec(line)?.[1];
		if (id !== undefined) defined.add(id.toLowerCase());
	}

	const marks: Mark[] = [];
	/** Footnotes written in place, `^[…]`: a citation inside one is part of its words. */
	const inline: { from: number; to: number }[] = [];
	for (const match of masked.matchAll(new RegExp(`${FOOTNOTE.source}|\\^\\[`, 'g'))) {
		if (inDefinition(match.index) || inline.some((span) => match.index >= span.from && match.index < span.to)) continue;
		const id = match[1]?.toLowerCase() ?? null;
		if (id !== null && !defined.has(id)) continue;
		const to = id === null ? inlineEnd(masked, match.index) : match.index + match[0].length;
		if (id === null) inline.push({ from: match.index, to });
		marks.push({ from: match.index, to, link: null, id });
	}
	links.forEach((link, i) => {
		const inPlace = inline.some((span) => link.from >= span.from && link.to <= span.to);
		if (footnotes[i] && !inDefinition(link.from) && !inPlace) marks.push({ from: link.from, to: link.to, link: i, id: null });
	});
	marks.sort((a, b) => a.from - b.from);

	const numbers: (number | null)[] = links.map(() => null);
	const own: OwnFootnote[] = [];
	let number = 0;
	let previous: Mark | null = null;
	let cited = false;
	for (const mark of marks) {
		const between = previous === null ? null : text.slice(previous.to, mark.from);
		let together = false;
		if (previous !== null && between !== null) {
			// Yours, then a citation followed by a stop: citeproc moves the
			// citation's footnote past the stop, which then stands between them.
			const moved = previous.link === null && mark.link !== null && MOVED.test(text.slice(mark.to, mark.to + 3));
			const touching = between === '' ? !moved : previous.link !== null && TOUCHING.test(between);
			const grouped = previous.link !== null && mark.link !== null && neighbours(between);
			together = grouped || ((cited || mark.link !== null) && touching);
		}
		if (!together) {
			number++;
			cited = false;
		}
		if (mark.link !== null) {
			numbers[mark.link] = number;
			cited = true;
		} else own.push({ from: mark.from, to: mark.to, id: mark.id, number });
		previous = mark;
	}
	return { links: numbers, own };
}

/**
 * The number each footnote in Obsidian's list at the end of the note has in
 * an export, in the list's order: each footnote of yours once, in the order
 * the note first refers to it, with the number of that first reference.
 */
export function listNumbers(own: readonly OwnFootnote[]): number[] {
	const seen = new Set<string>();
	const numbers: number[] = [];
	for (const footnote of own) {
		if (footnote.id !== null) {
			if (seen.has(footnote.id)) continue;
			seen.add(footnote.id);
		}
		numbers.push(footnote.number);
	}
	return numbers;
}

/** Which links pandoc made footnotes, in one string to compare, so the numbers are counted again only when that or the text changed. */
export function footnoteKey(shown: readonly (Shown | null)[]): string {
	return shown.map((cited) => (cited?.footnote ? '1' : '0')).join('');
}

/** The footnote numbers for a note whose links `shown` are, or null under a style without footnotes. */
export function footnotesFor(text: string, links: readonly NoteLink[], shown: readonly (Shown | null)[]): Footnotes | null {
	const footnotes = shown.map((cited) => cited?.footnote ?? false);
	return footnotes.includes(true) ? footnoteNumbers(text, links, footnotes) : null;
}
