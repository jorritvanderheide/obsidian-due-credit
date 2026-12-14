// Citations shown the way they read, in your citation style: [[jacobs2024]] as
// (Jacobs, 2024). Pandoc makes the words, with the same filter and citeproc an
// export runs, from a document of the note's links, one to a paragraph, in the
// note's order. So which links cite, what a label says and how the style
// writes it are an export's, and nothing here repeats them. This is what goes
// in and how what comes out is read back.
import { segments, splitFrontmatter, type Entry } from 'obsidian-citation-core';
import { byline } from './works';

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

/** The metadata pandoc gets to show a note's citations: only what changes their words, the note's language, and no reference list. */
export function citationMetadata(frontmatter: unknown): Record<string, unknown> {
	const lang = (frontmatter as { lang?: unknown } | null | undefined)?.lang;
	return { ...(typeof lang === 'string' ? { lang } : {}), 'suppress-bibliography': true };
}
