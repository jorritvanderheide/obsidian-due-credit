import { describe, expect, it } from 'vitest';
import { noteLinks } from '../src/core/citation-text';
import { footnoteKey, footnoteNumbers, footnotesFor, lineStarts, listNumbers } from '../src/core/footnotes';

const said = (text: string, key = 'a') => ({ text, key, footnote: false });
const note = (text: string, key = 'a') => ({ text, key, footnote: true });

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

describe('footnotesFor and footnoteKey', () => {
	it('counts only when pandoc made a footnote, and says which links it made footnotes', () => {
		const text = 'A [[a]] then [[b]].';
		const links = noteLinks(text);
		expect(footnotesFor(text, links, [said('(A)'), said('(B)')])).toBeNull();
		expect(footnotesFor(text, links, [note('A.'), null])?.links).toEqual([1, null]);
		expect(footnoteKey([note('A.'), null, said('x')])).toBe('100');
	});
});
