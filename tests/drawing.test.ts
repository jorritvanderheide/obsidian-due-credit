import { describe, expect, it } from 'vitest';
import { noteLinks } from '../src/core/citation-text';
import { listPlan, livePlan, look, matchDrawn, readingPlan, renumbered, sourcePlan, throughEdit, underCursor } from '../src/core/drawing';
import { footnoteNumbers, footnotesFor, lineStarts } from '../src/core/footnotes';
import { linesAt } from '../src/core/tables';

const said = (text: string, key = 'a') => ({ text, key, footnote: false });
const note = (text: string, key = 'a') => ({ text, key, footnote: true });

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

describe('matchDrawn for Markdown links', () => {
	it('matches a target Obsidian gives with .md or encoded', () => {
		const links = noteLinks('[x](Literature/smith%202017.md) and [[a]]');
		expect(matchDrawn(['Literature/smith 2017.md', 'a'], links)).toEqual([0, 1]);
	});
});

describe('look', () => {
	it('draws a footnote as its number, words as words, and a citation with none as the grey mark', () => {
		expect(look(note('Jacobs, 12.'), 3)).toEqual({ kind: 'footnote', number: 3, footnote: 'Jacobs, 12.' });
		expect(look(note('Jacobs, 12.'), null)).toEqual({ kind: 'words', text: 'Jacobs, 12.' });
		expect(look(said('(Jacobs, 2024)'), null)).toEqual({ kind: 'words', text: '(Jacobs, 2024)' });
		expect(look(said(''), null)).toEqual({ kind: 'silent', key: 'a' });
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
});
