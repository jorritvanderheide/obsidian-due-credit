// Tables, and other blocks Live Preview draws whole. It shows a table as a
// drawn block and edits a cell in an editor of its own. This finds where the
// tables, their cells and such a block's lines are in the note, and what a
// cell's editor draws with: its links' footnote numbers and the cursor.
import type { NoteLink } from './citation-text';
import { lineAt } from './footnotes';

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
