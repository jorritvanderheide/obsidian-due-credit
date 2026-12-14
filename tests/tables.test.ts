import { describe, expect, it } from 'vitest';
import { noteLinks } from '../src/core/citation-text';
import { livePlan } from '../src/core/drawing';
import { footnoteNumbers, lineStarts } from '../src/core/footnotes';
import { asInTable, blockLines, cellNumbers, cursorShown, findCell, linesAt, numbersInPart, tableCell, tableRanges } from '../src/core/tables';

const said = (text: string, key = 'a') => ({ text, key, footnote: false });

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
