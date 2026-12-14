import { describe, expect, it } from 'vitest';
import { asInTable, blockLines, cursorShown, findCell, linesAt, tableRanges, citationMetadata, citationsDocument, footnoteKey, numbersInPart, cellNumbers, tableCell, footnoteNumbers, footnotesFor, lineStarts, listNumbers, listPlan, livePlan, look, matchDrawn, noteLinks, proseOnly, readingPlan, renumbered, sameLinks, sourcePlan, throughEdit, writtenOf, plainText, shownCitations, shownNow, silentHint, underCursor } from '../src/core/citation-text';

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

describe('matchDrawn', () => {
	const links = noteLinks('[[a]] then [[b#p. 4|b, p. 4]] and [[a\\|see a]] again');

	it('matches each drawn link to the next one in the text with its target', () => {
		expect(matchDrawn(['a', 'b#p. 4', 'a'], links)).toEqual([0, 1, 2]);
	});

	it('gives -1 for a drawn link the text does not have, and goes on after it', () => {
		expect(matchDrawn(['a', 'Other', 'b#p. 4'], links)).toEqual([0, -1, 1]);
	});
});

describe('underCursor', () => {
	it('counts the cursor at either end of the link, and a selection over it', () => {
		const link = { from: 10, to: 15 };
		expect(underCursor([{ from: 10, to: 10 }], link)).toBe(true);
		expect(underCursor([{ from: 15, to: 15 }], link)).toBe(true);
		expect(underCursor([{ from: 2, to: 20 }], link)).toBe(true);
		expect(underCursor([{ from: 9, to: 9 }], link)).toBe(false);
		expect(underCursor([{ from: 16, to: 16 }], link)).toBe(false);
	});
});

describe('footnoteNumbers', () => {
	/** The numbers for a note where every link that cites is a footnote, and `[[x]]` is a link that doesn't cite. */
	const numbered = (text: string) => {
		const links = noteLinks(text);
		return footnoteNumbers(text, links, links.map((link) => link.target !== 'x')).links;
	};

	it('numbers citations in order', () => {
		expect(numbered('One [[a]]. Two [[b]]. Not [[x]]. Three [[c]].')).toEqual([1, 2, null, 3]);
	});

	it('counts your own footnotes, inline ones too, among them', () => {
		expect(numbered('A claim.[^n] Then [[a]]. Aside^[mine] and [[b]].\n\n[^n]: My note.')).toEqual([2, 4]);
	});

	it('gives neighbours one number, as the export puts them in one footnote', () => {
		expect(numbered('As shown [[a]]; [[b]] and [[c]] [[d]], then [[e]], [[f]].')).toEqual([1, 1, 2, 2, 3, 4]);
	});

	it("shares your footnote's number when only punctuation is between them", () => {
		expect(numbered('A claim [[a]].[^1] B [[b]][^2]. C[^3][[c]] holds. D[^4]. [[d]].\n\n[^1]: x\n[^2]: x\n[^3]: x\n[^4]: x')).toEqual([1, 2, 3, 5]);
		// Citeproc moves the citation's footnote past the stop, which then stands between the two.
		expect(numbered('C[^3][[c]].\n\n[^3]: x')).toEqual([2]);
	});

	it('keeps two footnotes of yours two, unless a citation joins them', () => {
		expect(numbered('A[^1][^2] then [[a]][^3][^4] and [[b]].\n\n[^1]: x\n[^2]: x\n[^3]: x\n[^4]: x')).toEqual([3, 4]);
	});

	it('gives a citation in a footnote of yours no number, and counts nothing in code or the properties', () => {
		const text = '---\nsee: "[^p]"\n---\nA claim[^1] and `[^c]` then [[b]].\n\n[^1]: As [[a]] says,\n    and [[c]] too.\n\nAfter [[d]].';
		expect(numbered(text)).toEqual([2, null, null, 3]);
	});
});

describe('footnoteNumbers for your own footnotes', () => {
	const own = (text: string) => {
		const links = noteLinks(text);
		return footnoteNumbers(text, links, links.map(() => true)).own.map(({ id, number }) => `${id ?? 'inline'}=${number}`);
	};

	it('gives each place your note refers to a footnote its number in the export', () => {
		expect(own('A[^a] then [[x]] and B^[here] and [[y]].[^b] Again[^a].\n\n[^a]: x\n[^b]: x')).toEqual(['a=1', 'inline=3', 'b=4', 'a=5']);
	});

	it('counts no reference to a footnote that is not defined, which stays as its words', () => {
		expect(own('A[^gone] then [[x]] and B[^a].\n\n[^a]: x')).toEqual(['a=2']);
		const links = noteLinks('A[^gone] then [[x]].');
		expect(footnoteNumbers('A[^gone] then [[x]].', links, [true]).links).toEqual([1]);
	});
});

describe('listNumbers', () => {
	it("numbers each footnote in Obsidian's list once, by where the note first refers to it", () => {
		const text = 'A[^a] then [[x]] and B^[here] and [[y]].[^b] Again[^a].\n\n[^a]: x\n[^b]: x';
		const links = noteLinks(text);
		expect(listNumbers(footnoteNumbers(text, links, [true, true]).own)).toEqual([1, 3, 4]);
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

describe('footnoteNumbers, the review cases', () => {
	const numbered = (text: string) => {
		const links = noteLinks(text);
		return footnoteNumbers(text, links, links.map(() => true)).links;
	};

	it('counts no citation in a comment, and none inside a footnote written in place', () => {
		expect(numbered('One %%[[a]]%% then [[b]].')).toEqual([1]);
		expect(numbered('Text^[see [[a]]] more [[b]].')).toEqual([null, 2]);
	});

	it('gives citations with a blank line between them a number each', () => {
		expect(numbered('End [[a]]\n\n[[b]] argues.')).toEqual([1, 2]);
		expect(numbered('End [[a]];\n[[b]] argues.')).toEqual([1, 1]);
		expect(numbered('End [[a]]; ; [[b]].')).toEqual([1, 2]);
	});

	it('counts a Markdown link that cites, as an export does', () => {
		expect(numbered('See [here](a) and [[b]].')).toEqual([1, 2]);
	});

	it('matches a footnote to its definition without regard to capitals, and takes an id with spaces', () => {
		const text = 'A[^X] then [[a]]. B[^my note] and [[b]].\n\n[^x]: x\n[^my note]: y';
		expect(numbered(text)).toEqual([2, 4]);
	});
});

describe('lineStarts', () => {
	it('gives where each line starts', () => {
		expect(lineStarts('ab\n\ncd')).toEqual([0, 3, 4]);
	});
});

describe('matchDrawn for Markdown links', () => {
	it('matches a target Obsidian gives with .md or encoded', () => {
		const links = noteLinks('[x](Literature/smith%202017.md) and [[a]]');
		expect(matchDrawn(['Literature/smith 2017.md', 'a'], links)).toEqual([0, 1]);
	});
});

describe('footnoteNumbers in quotes and with an ellipsis', () => {
	const numbered = (text: string) => {
		const links = noteLinks(text);
		return footnoteNumbers(text, links, links.map(() => true)).links;
	};

	it('puts citations together across the lines of a quote or callout, but not across a blank one', () => {
		expect(numbered('> x [[a]];\n> [[b]] then [[c]].')).toEqual([1, 1, 2]);
		expect(numbered('> [!note] Callout\n> x [[a]]\n> [[b]].')).toEqual([1, 1]);
		expect(numbered('> x [[a]]\n>\n> [[b]].')).toEqual([1, 2]);
	});

	it('joins a citation and your footnote across an ellipsis, as the export does', () => {
		expect(numbered('A [[a]]...[^1] then [[b]].\n\n[^1]: x')).toEqual([1, 2]);
		expect(numbered('A [[a]]…[^1] then [[b]].\n\n[^1]: x')).toEqual([1, 2]);
		expect(numbered('A[^1][[a]]... then [[b]].\n\n[^1]: x')).toEqual([1, 2]);
	});
});

const said = (text: string, key = 'a') => ({ text, key, footnote: false });
const note = (text: string, key = 'a') => ({ text, key, footnote: true });

describe('look', () => {
	it('draws a footnote as its number, words as words, and a citation with none as the grey mark', () => {
		expect(look(note('Jacobs, 12.'), 3)).toEqual({ kind: 'footnote', number: 3, footnote: 'Jacobs, 12.' });
		expect(look(note('Jacobs, 12.'), null)).toEqual({ kind: 'words', text: 'Jacobs, 12.' });
		expect(look(said('(Jacobs, 2024)'), null)).toEqual({ kind: 'words', text: '(Jacobs, 2024)' });
		expect(look(said(''), null)).toEqual({ kind: 'silent', key: 'a' });
	});
});

describe('footnotesFor and footnoteKey', () => {
	it('counts only when pandoc made a footnote, and says which links it made footnotes', () => {
		const text = 'A [[a]] then [[b]].';
		const links = noteLinks(text);
		expect(footnotesFor(text, links, [said('(A)'), said('(B)')])).toBeNull();
		expect(footnotesFor(text, links, [note('A.'), null])?.links).toEqual([1, null]);
		expect(footnoteKey([note('A.'), null, said('x')])).toBe('100');
	});
});

describe('readingPlan', () => {
	// Three sections: a paragraph with a citation and your footnote, one with a comment link and a Markdown link, then the definition.
	const text = 'One [[a]].[^1] Two [[b]].\n\nSee %%[[a]]%% and [x](c), [[b]].\n\n[^1]: Mine.';
	const links = noteLinks(text);
	const read = (shown: (ReturnType<typeof note> | null)[]) => {
		const numbers = footnotesFor(text, links, shown);
		return { starts: lineStarts(text), length: text.length, links, shown, numbers };
	};

	it('draws each link of a section as the note says, and numbers your footnotes there', () => {
		const plan = readingPlan(read([note('A.'), note('B.'), note('C.'), note('B.')]), { ...linesAt(lineStarts(text), text.length, 0, 0), hrefs: ['a', 'b'], refs: 1 });
		expect(plan.links).toEqual([
			{ kind: 'footnote', number: 1, footnote: 'A.' },
			{ kind: 'footnote', number: 2, footnote: 'B.' },
		]);
		expect(plan.refs).toEqual([1]);
	});

	it('matches no comment link, and a Markdown link by its target', () => {
		const plan = readingPlan(read([note('A.'), note('B.'), note('C.'), note('B.')]), { ...linesAt(lineStarts(text), text.length, 2, 2), hrefs: ['c', 'b'], refs: 0 });
		expect(plan.links).toEqual([
			{ kind: 'footnote', number: 3, footnote: 'C.' },
			{ kind: 'footnote', number: 4, footnote: 'B.' },
		]);
		expect(plan.refs).toBeNull();
	});

	it('leaves your footnotes alone when Obsidian drew another number of them, and a link the section lacks', () => {
		const plan = readingPlan(read([note('A.'), note('B.'), note('C.'), note('B.')]), { ...linesAt(lineStarts(text), text.length, 0, 0), hrefs: ['a', 'Elsewhere'], refs: 2 });
		expect(plan.links[1]).toBeNull();
		expect(plan.refs).toBeNull();
	});
});

describe('listPlan and renumbered', () => {
	it('numbers the list only when it has as many items as the note has footnotes', () => {
		const text = 'A[^a] then [[x]] and B[^b].\n\n[^a]: x\n[^b]: y';
		const numbers = footnoteNumbers(text, noteLinks(text), [true]);
		expect(listPlan(numbers, 2)).toEqual([1, 3]);
		expect(listPlan(numbers, 3)).toBeNull();
		expect(listPlan(null, 2)).toBeNull();
	});

	it("replaces the number in Obsidian's words, whatever is around it", () => {
		expect(renumbered('[2]', 5)).toBe('[5]');
		expect(renumbered('2', 12)).toBe('12');
	});
});

describe('throughEdit', () => {
	it('drops what the edit touched, moves the rest, and says which were kept', () => {
		const marks = [
			{ from: 0, to: 5, id: 'a' },
			{ from: 10, to: 15, id: 'b' },
			{ from: 20, to: 25, id: 'c' },
		];
		// Three characters typed at 12, inside b.
		const touches = (from: number, to: number) => from <= 12 && to >= 12;
		const map = (position: number) => (position > 12 ? position + 3 : position);
		expect(throughEdit(marks, touches, map)).toEqual({
			marks: [
				{ from: 0, to: 5, id: 'a' },
				{ from: 23, to: 28, id: 'c' },
			],
			kept: [0, 2],
		});
	});
});

describe('livePlan and sourcePlan', () => {
	const text = 'One [[a]][^1] and [x\ny](b) and ^[in place] [[d]].\n\n[^1]: Mine.';
	const links = noteLinks(text);
	const textOf = (from: number, to: number) => text.slice(from, to);

	it('draws what cites, not under the cursor or over a line break, and your [^id] but no footnote written in place', () => {
		const counted = footnoteNumbers(text, links, [true, true, true]);
		const shown = [note('A.'), note('B.'), note('D.')];
		const plan = livePlan(links, shown, counted.links, counted.own, [{ from: 0, to: 0 }], textOf);
		expect(plan.citations.map(({ link }) => link)).toEqual([0, 2]);
		expect(plan.footnotes.map(({ id }) => id)).toEqual(['1']);
		const cursorOnD = livePlan(links, shown, counted.links, counted.own, [{ from: links[2]!.from, to: links[2]!.from }], textOf);
		expect(cursorOnD.citations.map(({ link }) => link)).toEqual([0]);
	});

	it('marks in source mode only a citation that is a footnote with a number', () => {
		expect(sourcePlan([note('A.'), said('(B)'), note('C.'), undefined], [1, null, null, 2])).toEqual([0]);
	});
});

describe('citationMetadata', () => {
	it("passes the note's language and nothing else, and asks for no reference list", () => {
		expect(citationMetadata({ lang: 'en-GB', author: 'Ann', title: 'T' })).toEqual({ lang: 'en-GB', 'suppress-bibliography': true });
		expect(citationMetadata(null)).toEqual({ 'suppress-bibliography': true });
		expect(citationMetadata({ lang: ['nl'] })).toEqual({ 'suppress-bibliography': true });
	});
});

describe('throughEdit, the side a place keeps', () => {
	it('keeps text typed right before a place out of it, and text typed right after out of it too', () => {
		const asked: string[] = [];
		const map = (position: number, side: -1 | 1) => {
			asked.push(`${position}:${side}`);
			return position;
		};
		throughEdit([{ from: 4, to: 9 }], () => false, map);
		expect(asked).toEqual(['4:1', '9:-1']);
	});
});

describe('blockLines', () => {
	it('takes the lines from where a block starts down to the next blank line', () => {
		const text = 'Intro [[x]].\n\n> [!note] Title\n> [[a]] here\n> and [[b]]\n\nAfter [[c]].';
		const starts = lineStarts(text);
		expect(blockLines(text, starts, text.indexOf('> [!note]'))).toEqual({ lineStart: 2, lineEnd: 4 });
		expect(blockLines(text, starts, text.indexOf('After'))).toEqual({ lineStart: 6, lineEnd: 6 });
	});
});

describe('tableCell', () => {
	const text = 'Intro.\n\n| Who | What |\n| --- | --- |\n| [[a\\|see a]] [[b]] | [[c]] |\nno pipes | [[d]]\n';
	const starts = lineStarts(text);
	const from = text.indexOf('| Who');
	const cell = (row: number, column: number) => {
		const range = tableCell(text, starts, from, row, column);
		return range === null ? null : text.slice(range.from, range.to);
	};

	it('finds a cell by its row and column, past a link whose pipe is escaped', () => {
		expect(cell(0, 1)).toBe(' What ');
		expect(cell(1, 0)).toBe(' [[a\\|see a]] [[b]] ');
		expect(cell(1, 1)).toBe(' [[c]] ');
	});

	it('reads a row without the outer pipes, and has no cell past the last', () => {
		expect(cell(2, 1)).toBe(' [[d]]');
		expect(cell(1, 2)).toBeNull();
		expect(cell(9, 0)).toBeNull();
	});
});

describe('asInTable', () => {
	it("writes a link's label pipe as the note has it in a table", () => {
		expect(asInTable('[[a|see a, p. 4]]')).toBe('[[a\\|see a, p. 4]]');
		expect(asInTable('[[a\\|see a]]')).toBe('[[a\\|see a]]');
		expect(asInTable('[[a]]')).toBe('[[a]]');
	});
});

describe('numbersInPart', () => {
	const text = 'A [[a]] | [[b]] [[c]] | [[d]].';
	const links = noteLinks(text);
	const numbers = [1, 2, 3, 4];

	it("gives the part's links the note's numbers, in order", () => {
		expect(numbersInPart(links, numbers, { from: text.indexOf('| [[b'), to: text.lastIndexOf('|') }, 2)).toEqual([2, 3]);
	});

	it('gives none when the part has another number of links', () => {
		expect(numbersInPart(links, numbers, { from: text.indexOf('| [[b'), to: text.lastIndexOf('|') }, 3)).toEqual([null, null, null]);
	});
});

describe('cellNumbers', () => {
	it('takes the numbers found in the note', () => {
		expect(cellNumbers([2], [1], 1, true)).toEqual([2]);
		expect(cellNumbers([null], [1], 1, false)).toEqual([null]);
	});

	it('keeps the numbers found before while the note lags behind the cell and finds none', () => {
		expect(cellNumbers([null, null], [1, 2], 2, true)).toEqual([1, 2]);
	});

	it('keeps them only when there is one for each link', () => {
		expect(cellNumbers([null, null], [1], 2, true)).toEqual([null, null]);
	});
});

describe('tableRanges, and livePlan leaving tables alone', () => {
	const text = 'Before [[a]].\n\n| Who | What |\n| --- | :-: |\n| [[b]] | x |\nAfter | [[c]]\n\nNot a table | [[d]]\nmore\n';
	const starts = lineStarts(text);

	it('finds a table from its header to its last row', () => {
		const tables = tableRanges(text, starts);
		expect(tables.map(({ from, to }) => text.slice(from, to))).toEqual(['| Who | What |\n| --- | :-: |\n| [[b]] | x |\nAfter | [[c]]']);
	});

	it('draws no citation and no footnote of yours inside a table', () => {
		const links = noteLinks(text);
		const shown = links.map(() => said('(X)'));
		const plan = livePlan(links, shown, [], [], [], (from, to) => text.slice(from, to), { tables: tableRanges(text, starts) });
		expect(plan.citations.map(({ link }) => links[link]!.target)).toEqual(['a', 'd']);
	});
});

describe('findCell', () => {
	const text = 'Intro.\n\n| [[a\\|see a]] haha | two |\n| --- | --- |\n| two | [[b]] |\n';
	const tables = tableRanges(text, lineStarts(text));
	const found = (cellText: string) => {
		const range = findCell(text, tables, cellText);
		return range === null ? null : text.slice(range.from, range.to);
	};

	it("finds a cell by the text its editor holds, with a label's pipe unescaped", () => {
		expect(found('[[a|see a]] haha')).toBe(' [[a\\|see a]] haha ');
		expect(found('[[b]]')).toBe(' [[b]] ');
	});

	it('finds nothing for text no cell has, or two cells have', () => {
		expect(found('three')).toBeNull();
		expect(found('two')).toBeNull();
	});
});

describe('cursorShown', () => {
	it('counts the cursor only while the editor has focus, as Obsidian does', () => {
		const cursor = [{ from: 0, to: 0 }];
		expect(cursorShown(true, cursor)).toEqual(cursor);
		expect(cursorShown(false, cursor)).toEqual([]);
	});

	it("draws a citation at the start of a cell whose editor hasn't got focus yet", () => {
		const text = '[[a]] haha';
		const links = noteLinks(text);
		const plan = livePlan(links, [said('(A, 2024)')], [], [], cursorShown(false, [{ from: 0, to: 0 }]), (from, to) => text.slice(from, to));
		expect(plan.citations.map(({ link }) => link)).toEqual([0]);
	});
});

describe('the review before 2.2.3', () => {
	it('leaves a footnote citation as written in a table cell when its number is unknown, instead of its whole footnote', () => {
		const text = '[[a]] haha';
		const links = noteLinks(text);
		const textOf = (from: number, to: number) => text.slice(from, to);
		expect(livePlan(links, [note('Jacobs, The Long Title, 12.')], [null], [], [], textOf, { footnotesNeedNumbers: true }).citations).toEqual([]);
		expect(livePlan(links, [note('Jacobs, 12.')], [3], [], [], textOf, { footnotesNeedNumbers: true }).citations).toEqual([{ link: 0, look: { kind: 'footnote', number: 3, footnote: 'Jacobs, 12.' } }]);
		// Elsewhere a footnote without a number is one inside a footnote of yours, which shows its words.
		expect(livePlan(links, [note('Jacobs, 12.')], [null], [], [], textOf).citations).toEqual([{ link: 0, look: { kind: 'words', text: 'Jacobs, 12.' } }]);
	});

	it('finds no table under a line of text, which makes the lines a paragraph, and does after a heading or a blank line', () => {
		const text = 'A line of text\n| a | b |\n| - | - |\n\n## Heading\n| c | d |\n| - | - |\n';
		const tables = tableRanges(text, lineStarts(text));
		expect(tables.map(({ from, to }) => text.slice(from, to))).toEqual(['| c | d |\n| - | - |']);
	});

	it('finds a cell whose editor shows a <br> as a line break', () => {
		const text = '| [[a]]<br>more | x |\n| --- | --- |\n';
		const range = findCell(text, tableRanges(text, lineStarts(text)), '[[a]]\nmore');
		expect(range === null ? null : text.slice(range.from, range.to)).toBe(' [[a]]<br>more ');
	});

	it('has no cell in the line after a table', () => {
		const text = '| a | b |\n| - | - |\n| c | d |\nAfter.\n';
		const starts = lineStarts(text);
		expect(tableCell(text, starts, 0, 2, 0)).toBeNull();
	});

	it("draws no footnote of yours inside a table either, which the cell's editor and the drawn table show", () => {
		const text = 'Before.[^1]\n\n| x[^1] | y |\n| - | - |\n\n[^1]: Mine.';
		const links = noteLinks(text);
		const counted = footnoteNumbers(text, links, []);
		const plan = livePlan(links, [], [], counted.own, [], (from, to) => text.slice(from, to), { tables: tableRanges(text, lineStarts(text)) });
		expect(plan.footnotes.map(({ from }) => text.slice(from, from + 4))).toEqual(['[^1]']);
		expect(plan.footnotes[0]!.from).toBe(text.indexOf('[^1]'));
	});

	it('reads the lines at the end of a note, without a line break after them', () => {
		const text = 'one\ntwo';
		expect(linesAt(lineStarts(text), text.length, 1, 1)).toEqual({ from: 4, to: 7 });
	});
});

describe('tableRanges, where Obsidian starts a table', () => {
	const found = (text: string) => tableRanges(text, lineStarts(text)).map(({ from, to }) => text.slice(from, to));
	const table = '| a | b |\n| - | - |';

	it('starts a table after a heading, its underline, a blank line or the properties', () => {
		expect(found(`# Title\n${table}`)).toEqual([table]);
		expect(found(`Title\n===\n${table}`)).toEqual([table]);
		expect(found(`Title\n---\n${table}`)).toEqual([table]);
		expect(found(`---\ntags: x\n---\n${table}`)).toEqual([table]);
		expect(found(`Para.\n\n${table}`)).toEqual([table]);
	});

	it('starts none under a tag line, a rule after a blank line, or a line of text', () => {
		expect(found(`#reading\n${table}`)).toEqual([]);
		expect(found(`Para.\n\n---\n${table}`)).toEqual([]);
		expect(found(`Para.\n${table}`)).toEqual([]);
	});
});

describe('findCell with <br> at a cell edge', () => {
	it('finds a cell that ends with <br>, which its editor holds as a line break', () => {
		const text = '| [[a]]<br> | x |\n| --- | --- |\n';
		const range = findCell(text, tableRanges(text, lineStarts(text)), '[[a]]\n');
		expect(range === null ? null : text.slice(range.from, range.to)).toBe(' [[a]]<br> ');
	});
});
