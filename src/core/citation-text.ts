// Citations shown the way they read, in your citation style: [[jacobs2024]] as
// (Jacobs, 2024). Pandoc makes the words, with the same filter and citeproc an
// export runs, from a document of the note's links, one to a paragraph, in the
// note's order. So which links cite, what a label says and how the style
// writes it are an export's, and nothing here repeats them. This is what goes
// in and how what comes out is read back.
import { byline, segments, splitFrontmatter, type Entry } from 'obsidian-citation-core';

/** A link in a note that could be a citation, and where it sits: its target and label as written, a Markdown link's decoded. */
export interface NoteLink {
	from: number;
	to: number;
	target: string;
	label: string | null;
}

/** A wikilink on one line, or an embed when it starts with `!`, as the core's `linkAt` reads one. */
const LINK = /(!?)\[\[([^[\]|\n]+)(?:\|([^[\]\n]*))?\]\]/g;

/**
 * A Markdown link, as the core's `wikilinked` reads one: not an image, an
 * escaped bracket or a footnote; its words, and its target, bare or in `<…>`,
 * then perhaps a title.
 */
const MARKDOWN_LINK = /(?<!!)(?<!(?<!\\)(?:\\\\)*\\)\[(?!\^)((?:[^[\]]|\[[^[\]]*\])*)\]\((<[^>\n]*>|(?:[^()\s]|\([^()\s]*\))+)(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^()\n]*\)))?\)/g;

/** A Markdown link's target as the note it links to, `Literature/a#p. 4`, or null for one that isn't a note, as `wikilinked` decides. */
function markdownTarget(words: string, written: string): string | null {
	const bare = written.startsWith('<') ? written.slice(1, -1) : written;
	const hash = bare.indexOf('#');
	const rawPath = hash === -1 ? bare : bare.slice(0, hash);
	if (words.includes('![') || /^[a-z][\w+.-]*:/i.test(rawPath) || rawPath === '' || rawPath.endsWith('/')) return null;
	const name = rawPath.slice(rawPath.lastIndexOf('/') + 1);
	if (/\.[A-Za-z0-9]+$/.test(name) && !/\.md$/i.test(name)) return null;
	try {
		const path = decodeURIComponent(rawPath).replace(/\.md$/i, '');
		const fragment = hash === -1 ? '' : decodeURIComponent(bare.slice(hash));
		return /[|[\]#^]/.test(path) || /[|[\]]/.test(fragment) ? null : path + fragment;
	} catch {
		return null;
	}
}

/**
 * The text with what an export leaves out blanked, character for character,
 * so every place stays where it is: the properties block, code, and
 * `%%comments%%` and `<!-- HTML comments -->`, read the way the core's
 * `splitComments` reads them. Line breaks stay.
 */
export function proseOnly(text: string): string {
	const body = splitFrontmatter(text).body;
	const blank = (part: string) => part.replace(/[^\n]/g, '\u0000');
	const parts = [blank(text.slice(0, text.length - body.length))];
	let closer: string | null = null;
	for (const segment of segments(body)) {
		// Code is only characters, in a comment or not.
		if (segment.code) {
			parts.push(blank(segment.text));
			continue;
		}
		let rest = segment.text;
		while (rest !== '') {
			if (closer === null) {
				const open = /%%|<!--/.exec(rest);
				if (!open) {
					parts.push(rest);
					break;
				}
				parts.push(rest.slice(0, open.index), blank(open[0]));
				closer = open[0] === '%%' ? '%%' : '-->';
				rest = rest.slice(open.index + open[0].length);
			} else {
				const at = rest.indexOf(closer);
				if (at === -1) {
					parts.push(blank(rest));
					break;
				}
				parts.push(blank(rest.slice(0, at + closer.length)));
				rest = rest.slice(at + closer.length);
				closer = null;
			}
		}
	}
	return parts.join('');
}

/**
 * Every link in the text that could be a citation, wikilinks and Markdown
 * links to notes, in order: none in code or a comment, which an export leaves
 * out, no embed, which isn't a citation, and none in the note's properties
 * block.
 */
export function noteLinks(text: string): NoteLink[] {
	const prose = proseOnly(text);
	const found: NoteLink[] = [];
	for (const match of prose.matchAll(LINK)) {
		if (match[1] || match[2] === undefined) continue;
		found.push({ from: match.index, to: match.index + match[0].length, target: match[2], label: match[3] ?? null });
	}
	// Markdown links outside the wikilinks, whose labels can hold brackets too.
	const chars = prose.split('');
	for (const link of found) chars.fill('\u0000', link.from, link.to);
	for (const match of chars.join('').matchAll(MARKDOWN_LINK)) {
		const target = markdownTarget(match[1] ?? '', match[2] ?? '');
		if (target === null) continue;
		const words = (match[1] ?? '').trim();
		found.push({ from: match.index, to: match.index + match[0].length, target, label: words === '' ? null : words });
	}
	return found.sort((a, b) => a.from - b.from);
}

/** Each link as written in `text`, of which they're the `noteLinks`: what pandoc is asked about. */
export function writtenOf(text: string, links: readonly NoteLink[]): string[] {
	return links.map((link) => text.slice(link.from, link.to));
}

/**
 * The document pandoc makes the citations from: each link as written, a
 * paragraph of its own, so the nth paragraph that comes back is the nth link.
 * In the note's order, since a footnote style writes a work cited again
 * shorter, or as "Ibid.".
 */
export function citationsDocument(written: readonly string[]): string {
	return written.join('\n\n') + '\n';
}

/** An element of pandoc's JSON. */
interface Node {
	t: string;
	c?: unknown;
}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).t === 'string';
const nodes = (value: unknown): Node[] => (Array.isArray(value) ? value.filter(isNode) : []);

/** Inline elements as plain text, the way pandoc's `stringify` reads them, with quotes and a footnote's words kept. */
export function plainText(inlines: unknown): string {
	return nodes(inlines)
		.map((node): string => {
			const c = node.c;
			switch (node.t) {
				case 'Str':
					return typeof c === 'string' ? c : '';
				case 'Space':
				case 'SoftBreak':
				case 'LineBreak':
					return ' ';
				case 'Emph':
				case 'Strong':
				case 'Underline':
				case 'Strikeout':
				case 'Superscript':
				case 'Subscript':
				case 'SmallCaps':
					return plainText(c);
				case 'Quoted': {
					const [kind, inner]: unknown[] = Array.isArray(c) ? (c as unknown[]) : [];
					const double = isNode(kind) && kind.t === 'DoubleQuote';
					return double ? `“${plainText(inner)}”` : `‘${plainText(inner)}’`;
				}
				case 'Span':
				case 'Link':
				case 'Cite':
					return Array.isArray(c) ? plainText(c[1]) : '';
				case 'Code':
				case 'Math':
					return Array.isArray(c) && typeof c[1] === 'string' ? c[1] : '';
				case 'Note':
					return nodes(c)
						.map((block) => plainText(block.c))
						.join(' ');
				default:
					return '';
			}
		})
		.join('')
		.replace(/\s+/g, ' ')
		.trim();
}

/** What a link that cites shows: the citation's words, and the key it cites. */
export interface Shown {
	/**
	 * The words, a footnote's under a footnote style. Empty when the style
	 * prints nothing for it, as MLA does for a citation without the author or a
	 * page: the sentence names the author, and the list of works the rest.
	 */
	text: string;
	key: string;
	/** Whether the style made it a footnote, which the note shows as its number. */
	footnote: boolean;
}

/**
 * What each link shows, read from pandoc's JSON for `citationsDocument`, or
 * null for a link that doesn't cite, which comes back as its words. Null for
 * all of them when the paragraphs don't match the links one to one, since
 * then which is which is a guess.
 */
export function shownCitations(json: unknown, count: number): (Shown | null)[] | null {
	const blocks = nodes((json as { blocks?: unknown } | null)?.blocks).filter((block) => block.t === 'Para' || block.t === 'Plain');
	if (blocks.length !== count) return null;
	return blocks.map((block) => {
		const cite = nodes(block.c).find((inline) => inline.t === 'Cite');
		if (cite === undefined) return null;
		const [citations]: unknown[] = Array.isArray(cite.c) ? (cite.c as unknown[]) : [];
		const first: unknown = Array.isArray(citations) ? citations[0] : undefined;
		const key = (first as { citationId?: unknown } | undefined)?.citationId;
		if (typeof key !== 'string') return null;
		const [, content]: unknown[] = Array.isArray(cite.c) ? (cite.c as unknown[]) : [];
		const footnote = nodes(content).some((inline) => inline.t === 'Note');
		return { text: plainText([cite]), key, footnote };
	});
}

/** What pandoc made of the links of a note, as they were written then. */
export interface Rendered {
	written: readonly string[];
	shown: readonly (Shown | null)[];
}

/** Whether two lists of links as written are the same links, in the same order. */
export function sameLinks(a: readonly string[], b: readonly string[]): boolean {
	return a.length === b.length && a.every((text, i) => text === b[i]);
}

/**
 * What each link shows while pandoc hasn't caught up with the note: the last
 * words for the same link, or nothing for a link that's new. Exact when the
 * links are as they were; otherwise each takes the words of the first link
 * written the same way.
 */
export function shownNow(rendered: Rendered | undefined, written: readonly string[]): (Shown | null)[] {
	if (rendered === undefined) return written.map(() => null);
	if (sameLinks(rendered.written, written)) return [...rendered.shown];
	const byText = new Map<string, Shown | null>();
	rendered.written.forEach((text, i) => {
		if (!byText.has(text)) byText.set(text, rendered.shown[i] ?? null);
	});
	return written.map((text) => byText.get(text) ?? null);
}

/**
 * What hovering over a citation the style prints nothing for says: which
 * paper it cites, and that it isn't missing.
 */
export function silentHint(key: string, entry: Entry | undefined): string {
	const paper = entry === undefined ? key : [byline(entry), entry.title].filter(Boolean).join(', ') || key;
	return `${paper}. Your citation style prints nothing for this citation here.`;
}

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
function lineAt(starts: readonly number[], offset: number): number {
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

/** Which links pandoc made footnotes, in one string to compare, so the numbers are counted again only when that or the text changed. */
export function footnoteKey(shown: readonly (Shown | null)[]): string {
	return shown.map((cited) => (cited?.footnote ? '1' : '0')).join('');
}

/** The footnote numbers for a note whose links `shown` are, or null under a style without footnotes. */
export function footnotesFor(text: string, links: readonly NoteLink[], shown: readonly (Shown | null)[]): Footnotes | null {
	const footnotes = shown.map((cited) => cited?.footnote ?? false);
	return footnotes.includes(true) ? footnoteNumbers(text, links, footnotes) : null;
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

/** The metadata pandoc gets to show a note's citations: only what changes their words, the note's language, and no reference list. */
export function citationMetadata(frontmatter: unknown): Record<string, unknown> {
	const lang = (frontmatter as { lang?: unknown } | null | undefined)?.lang;
	return { ...(typeof lang === 'string' ? { lang } : {}), 'suppress-bibliography': true };
}

/** Where the lines from `lineStart` to `lineEnd` are in the note. */
export function linesAt(starts: readonly number[], length: number, lineStart: number, lineEnd: number): { from: number; to: number } {
	return { from: starts[lineStart] ?? length, to: starts[lineEnd + 1] ?? length };
}

/**
 * The lines of the block that starts at `from`, as Live Preview draws a table
 * or a callout: down to the line before the next blank one, or the note's end.
 * Obsidian gives a block it draws that way no lines of its own, only where it
 * starts in the editor.
 */
export function blockLines(text: string, starts: readonly number[], from: number): { lineStart: number; lineEnd: number } {
	const lineStart = lineAt(starts, from);
	let lineEnd = lineStart;
	while (lineEnd + 1 < starts.length) {
		const next = text.slice(starts[lineEnd + 1], starts[lineEnd + 2] ?? text.length);
		if (next.trim() === '') break;
		lineEnd++;
	}
	return { lineStart, lineEnd };
}

/**
 * The cells of a table's row, as where each starts and ends in the line. Cells
 * are split at each `|` without a `\` before it, which is how a link's pipe is
 * written in a table. A pipe at the start or the end opens or closes the row.
 */
function rowCells(source: string): { from: number; to: number }[] {
	const pipes: number[] = [];
	for (let i = 0; i < source.length; i++) {
		if (source[i] !== '|') continue;
		let slashes = 0;
		while (source[i - 1 - slashes] === '\\') slashes++;
		if (slashes % 2 === 0) pipes.push(i);
	}
	const bounds = [-1, ...pipes, source.length];
	let cells = bounds.slice(0, -1).map((at, i) => ({ from: at + 1, to: bounds[i + 1]! }));
	if (source.trimStart().startsWith('|')) cells = cells.slice(1);
	if (source.trimEnd().endsWith('|') && cells.length > 0 && source.slice(cells[cells.length - 1]!.from).trim() === '') cells = cells.slice(0, -1);
	return cells;
}

/**
 * Where a cell of the table that starts at `from` is in the note: `row` 0 is
 * the header, 1 the first row under the line of dashes, and `column` counts
 * from 0, as a drawn table's `rowIndex` and `cellIndex` do. Cells are split at
 * each `|` without a `\` before it, which is how a link's pipe is written in a
 * table. Null when the table has no such cell.
 */
export function tableCell(text: string, starts: readonly number[], from: number, row: number, column: number): { from: number; to: number } | null {
	const line = lineAt(starts, from) + (row === 0 ? 0 : row + 1);
	const lineFrom = starts[line];
	if (lineFrom === undefined) return null;
	const lineTo = (starts[line + 1] ?? text.length + 1) - 1;
	// Past the table's last row there are no cells.
	if (!text.slice(lineFrom, lineTo).includes('|')) return null;
	const cell = rowCells(text.slice(lineFrom, lineTo))[column];
	return cell === undefined ? null : { from: lineFrom + cell.from, to: lineFrom + cell.to };
}

/**
 * Where the table cell whose text a cell's editor holds is in the note, found
 * among `tables` by its text: the editor writes a label's `\|` as `|`. Null
 * when no cell has that text, or more than one does, since which it is would
 * be a guess.
 */
export function findCell(text: string, tables: readonly { from: number; to: number }[], cellText: string): { from: number; to: number } | null {
	const wanted = cellText.trim();
	const found: { from: number; to: number }[] = [];
	for (const table of tables) {
		let at = table.from;
		for (const line of text.slice(table.from, table.to).split('\n')) {
			for (const cell of rowCells(line)) {
				const source = line.slice(cell.from, cell.to).trim();
				// The cell's editor holds a label's `\|` as `|`, and `<br>` as a line break.
				const shown = line.slice(cell.from, cell.to).replace(/\\\|/g, '|').replace(/<br>/gi, '\n').trim();
				if (source === wanted || shown === wanted) found.push({ from: at + cell.from, to: at + cell.to });
			}
			at += line.length + 1;
		}
	}
	return found.length === 1 ? found[0]! : null;
}

/**
 * A link as the note has it in a table, from how a table cell's editor shows
 * it: the editor writes the pipe of a link's label as `|`, the note as `\|`.
 */
export function asInTable(written: string): string {
	return written.replace(/^(\[\[[^|\]\\]*)\|/, '$1\\|');
}

/**
 * The footnote numbers of a part of the note shown in an editor of its own, a
 * table cell being edited: the note's links in that part, in order, give theirs
 * to the part's, when there are as many. Otherwise none, since which is which
 * would be a guess.
 */
export function numbersInPart(links: readonly NoteLink[], numbers: readonly (number | null)[], part: { from: number; to: number }, count: number): (number | null)[] {
	const inPart = links.map((link, i) => ({ link, i })).filter(({ link }) => link.from >= part.from && link.to <= part.to);
	if (inPart.length !== count) return Array.from({ length: count }, () => null);
	return inPart.map(({ i }) => numbers[i] ?? null);
}

/**
 * The footnote numbers a table cell's editor draws with: those `found` in the
 * note for its links. While you type, the note has your change only a moment
 * later (`lagging`), and finds none for the cell's new text: the numbers found
 * before, moved with the text, stand until then, and only when there's one
 * for each of the cell's `count` links.
 */
export function cellNumbers(found: (number | null)[], before: (number | null)[], count: number, lagging: boolean): (number | null)[] {
	const unknown = found.every((number) => number === null);
	return unknown && lagging && before.length === count ? before : found;
}

/** A table's second line: dashes, colons and pipes, with at least one pipe. */
const TABLE_RULE = /^(?=[^\n]*\|)(?=[^\n]*-)[ \t|:-]+$/;

/**
 * Where the note's tables are: a line with a `|` that starts a block, a line
 * of dashes under it, and the lines with a `|` after them, until one without
 * or a blank line.
 * Live Preview shows a table as a drawn block, never as its lines.
 */
export function tableRanges(text: string, starts: readonly number[]): { from: number; to: number }[] {
	const line = (i: number) => text.slice(starts[i], (starts[i + 1] ?? text.length + 1) - 1);
	// The properties block's closing line, which a table may follow directly.
	let propertiesEnd = -1;
	if (line(0) === '---') {
		for (let i = 1; i < starts.length; i++) {
			if (line(i) === '---') {
				propertiesEnd = i;
				break;
			}
		}
	}
	/**
	 * Whether the line can stand right above a table: as Obsidian has it, a
	 * blank line, a heading (`# Title`, with a space, or the underline of one),
	 * or the end of the properties. Any other line makes the table a paragraph.
	 */
	const startsBlock = (i: number) => {
		if (i < 0 || i === propertiesEnd) return true;
		const above = line(i).trim();
		if (above === '' || /^#{1,6}(\s|$)/.test(above)) return true;
		// `===` or `---` under a line of text underlines it as a heading; after a blank line, `---` is a rule.
		return /^(=+|-+)$/.test(above) && i > 0 && line(i - 1).trim() !== '';
	};
	const tables: { from: number; to: number }[] = [];
	for (let i = 0; i + 1 < starts.length; i++) {
		if (!line(i).includes('|') || !TABLE_RULE.test(line(i + 1)) || !startsBlock(i - 1)) continue;
		let end = i + 1;
		while (end + 1 < starts.length && line(end + 1).includes('|') && line(end + 1).trim() !== '') end++;
		tables.push({ from: starts[i]!, to: (starts[end + 1] ?? text.length + 1) - 1 });
		i = end;
	}
	return tables;
}

/**
 * The cursor and selections that show a link as written: none while the
 * editor doesn't have focus, as Obsidian's own Live Preview does. A table
 * cell's editor is made with its cursor at the start, before it has focus:
 * counting that cursor would show a citation at the start of the cell as its
 * key for a moment, wider than the cell Obsidian holds at its drawn width.
 */
export function cursorShown(focused: boolean, ranges: readonly { from: number; to: number }[]): readonly { from: number; to: number }[] {
	return focused ? ranges : [];
}
