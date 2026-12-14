import { describe, expect, it } from 'vitest';
import { citationMetadata, citationsDocument, noteLinks, proseOnly, sameLinks, writtenOf, plainText, shownCitations, shownNow, silentHint } from '../src/core/citation-text';

const str = (c: string) => ({ t: 'Str', c });
const space = { t: 'Space' };
const words = (text: string) => text.split(' ').flatMap((word, i) => (i === 0 ? [str(word)] : [space, str(word)]));
const cite = (inlines: unknown[], key = 'a') => ({ t: 'Cite', c: [[{ citationId: key }], inlines] });
const para = (...inlines: unknown[]) => ({ t: 'Para', c: inlines });

describe('noteLinks', () => {
	it('finds each wikilink with where it is, its target and its label', () => {
		const text = 'As [[a]] and [[b|see b, p. 4]] say.';
		expect(noteLinks(text)).toEqual([
			{ from: 3, to: 8, target: 'a', label: null },
			{ from: 13, to: 30, target: 'b', label: 'see b, p. 4' },
		]);
		expect(text.slice(13, 30)).toBe('[[b|see b, p. 4]]');
	});

	it('leaves embeds, code and the properties alone', () => {
		const text = '---\nsource: "[[a]]"\n---\n![[a]] `[[a]]` [[b]]\n```\n[[a]]\n```\n';
		const found = noteLinks(text);
		expect(found.map((link) => link.target)).toEqual(['b']);
		expect(text.slice(found[0]!.from, found[0]!.to)).toBe('[[b]]');
	});

	it('takes no link across a line break, which Obsidian does not either', () => {
		expect(noteLinks('[[a|see\nb]] [[c]]').map((link) => link.target)).toEqual(['c']);
	});
});

describe('writtenOf', () => {
	it('gives each link as written, in order', () => {
		const text = 'As [[a]] and [x](b.md) say.';
		expect(writtenOf(text, noteLinks(text))).toEqual(['[[a]]', '[x](b.md)']);
	});
});

describe('citationsDocument', () => {
	it('puts each link in a paragraph of its own, in order', () => {
		expect(citationsDocument(['[[a]]', '[[b|-b, p. 4]]'])).toBe('[[a]]\n\n[[b|-b, p. 4]]\n');
	});
});

describe('plainText', () => {
	it('reads words, spaces and emphasis as text', () => {
		expect(plainText([str('See'), space, { t: 'Emph', c: words('Situated Knowing') }, str(',')])).toBe('See Situated Knowing,');
	});

	it('keeps quotes, and the words in a span or a footnote', () => {
		expect(plainText([{ t: 'Quoted', c: [{ t: 'DoubleQuote' }, words('The Crisis')] }])).toBe('“The Crisis”');
		expect(plainText([{ t: 'Span', c: [['', [], []], [str('“'), str('The'), str('”')]] }])).toBe('“The”');
		expect(plainText([{ t: 'Note', c: [para(...words('Jacobs, 12.'))] }])).toBe('Jacobs, 12.');
	});

	it('reads what is not pandoc JSON as nothing', () => {
		expect(plainText(null)).toBe('');
		expect(plainText([{ c: 'no type' }, 3])).toBe('');
	});
});

describe('shownCitations', () => {
	it('reads each paragraph as the citation of one link, or null for one that is words', () => {
		const json = {
			blocks: [para(cite(words('(Jacobs & Marsh, 2024)'), 'jacobs2024')), para(...words('My idea')), para(cite([{ t: 'Note', c: [para(...words('Okafor, Situated Knowing, 12.'))] }], 'okafor2019'))],
		};
		expect(shownCitations(json, 3)).toEqual([{ text: '(Jacobs & Marsh, 2024)', key: 'jacobs2024', footnote: false }, null, { text: 'Okafor, Situated Knowing, 12.', key: 'okafor2019', footnote: true }]);
	});

	it('keeps a citation the style prints nothing for, with no words', () => {
		expect(shownCitations({ blocks: [para(cite([], 'baumer2011'))] }, 1)).toEqual([{ text: '', key: 'baumer2011', footnote: false }]);
	});

	it('gives nothing when the paragraphs and the links do not match one to one', () => {
		expect(shownCitations({ blocks: [para(cite(words('(A, 2024)')))] }, 2)).toBeNull();
		expect(shownCitations(null, 0)).toEqual([]);
	});
});

describe('shownNow', () => {
	const a1 = { text: 'A1', key: 'a', footnote: false };
	const a2 = { text: 'A2', key: 'a', footnote: false };
	const rendered = { written: ['[[a]]', '[[b]]', '[[a]]'], shown: [a1, null, a2] };

	it('shows nothing before pandoc has run', () => {
		expect(shownNow(undefined, ['[[a]]'])).toEqual([null]);
	});

	it('shows what pandoc made while the links are as they were', () => {
		expect(shownNow(rendered, ['[[a]]', '[[b]]', '[[a]]'])).toEqual([a1, null, a2]);
	});

	it('takes the words of a link written the same way once they change, and nothing for a new one', () => {
		expect(shownNow(rendered, ['[[c]]', '[[a]]', '[[b]]'])).toEqual([null, a1, null]);
	});
});

describe('sameLinks', () => {
	it('is true only for the same links in the same order', () => {
		expect(sameLinks(['[[a]]', '[[b]]'], ['[[a]]', '[[b]]'])).toBe(true);
		expect(sameLinks(['[[a]]', '[[b]]'], ['[[b]]', '[[a]]'])).toBe(false);
		expect(sameLinks(['[[a]]'], ['[[a]]', '[[a]]'])).toBe(false);
		expect(sameLinks([], [])).toBe(true);
	});
});

describe('silentHint', () => {
	it('names the paper, and says the style prints nothing for it', () => {
		const entry = { key: 'baumer2011', names: ['Baumer', 'Silberman'], more: false, year: '2011', title: 'When the Implication Is Not to Design' };
		expect(silentHint('baumer2011', entry)).toBe('Baumer and Silberman 2011, When the Implication Is Not to Design. Your citation style prints nothing for this citation here.');
		expect(silentHint('baumer2011', undefined)).toBe('baumer2011. Your citation style prints nothing for this citation here.');
	});
});

describe('proseOnly', () => {
	it('blanks what an export leaves out, keeping every place and line break', () => {
		const text = '---\nk: v\n---\nSee %%[[a]]%% and <!-- [[b]] --> `[[c]]` [[d]].\n%%open\nto the end';
		const prose = proseOnly(text);
		expect(prose.length).toBe(text.length);
		expect(prose.split('\u0000').join('_').replace(/_+/g, '_')).toBe('_\n_\n_\nSee _ and _ _ [[d]].\n_\n_');
	});
});

describe('noteLinks, the review cases', () => {
	it('leaves links in comments out, as an export does', () => {
		expect(noteLinks('One %%[[a]]%% then <!-- [[b]] --> [[c]].').map((link) => link.target)).toEqual(['c']);
	});

	it('reads a Markdown link to a note as a link, and not one to the web or a file', () => {
		const text = 'See [Smith](Literature/smith%202017.md#p.%204) and [site](https://x.org/a), [pdf](a.pdf), ![img](a.md), [[b]].';
		expect(noteLinks(text).map(({ target, label }) => [target, label])).toEqual([
			['Literature/smith 2017#p. 4', 'Smith'],
			['b', null],
		]);
	});
});

describe('citationMetadata', () => {
	it("passes the note's language and nothing else, and asks for no reference list", () => {
		expect(citationMetadata({ lang: 'en-GB', author: 'Ann', title: 'T' })).toEqual({ lang: 'en-GB', 'suppress-bibliography': true });
		expect(citationMetadata(null)).toEqual({ 'suppress-bibliography': true });
		expect(citationMetadata({ lang: ['nl'] })).toEqual({ 'suppress-bibliography': true });
	});
});
