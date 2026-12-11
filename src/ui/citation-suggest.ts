// Type @ to cite. The list opens on the @, with the works in the
// bibliography's order, as many as the list shows, and what follows the @
// searches the bibliography by the same text as Insert citation's picker,
// though word for word where the picker matches loosely, since Enter here
// replaces what you typed. Picking a work puts the same link in its place.
// Escape, a space, or a search that finds nothing leaves the @ as typed. After
// -@ the citation leaves the author out, the way pandoc's [-@key] does, and a
// # after the search starts a page: @marsh#12.
import { EditorSuggest, prepareSimpleSearch, type Editor, type EditorPosition, type EditorSuggestContext, type EditorSuggestTriggerInfo, type Instruction } from 'obsidian';
import { citeQuery, type Entry } from 'obsidian-citation-core';
import { citationFor, worksToSuggest } from '../commands/cite';
import { orderWorks } from '../core/works';
import { drawWork, workText } from './citation-picker';
import type { Context } from '../context';

/** The hints under the list, for what the search typed so far will write. */
function instructions(author: boolean, page: boolean): Instruction[] {
	const without = author ? '' : ' without the author';
	const withPage = !page ? '' : author ? ' with the page' : ', with the page';
	return [
		{ command: '↵', purpose: `cite${without}${withPage}` },
		{ command: 'esc', purpose: author ? 'keep the @' : 'keep the -@' },
		...(author ? [{ command: '-@', purpose: 'cite without the author' }] : []),
		...(page ? [] : [{ command: '#12', purpose: 'add page 12' }]),
	];
}

export class CitationSuggest extends EditorSuggest<Entry> {
	/** Whether the search open now cites with the author, as `@` does and `-@` doesn't. */
	private author = true;
	/** The page typed after `#` in the search open now, or empty. */
	private page = '';

	constructor(private readonly host: Context) {
		super(host.app);
		this.limit = 20;
		this.setInstructions(instructions(true, false));
	}

	onTrigger(cursor: EditorPosition, editor: Editor): EditorSuggestTriggerInfo | null {
		if (!this.host.settings.citeOnAt) return null;
		const found = citeQuery(editor.getLine(cursor.line).slice(0, cursor.ch), () => editor.getRange({ line: 0, ch: 0 }, cursor));
		if (found === null) return null;
		if (found.author !== this.author || (found.page === '') !== (this.page === '')) this.setInstructions(instructions(found.author, found.page !== ''));
		this.author = found.author;
		this.page = found.page;
		return { start: { line: cursor.line, ch: found.from }, end: cursor, query: found.query };
	}

	/** Every work the search finds by author, year, title or key, best first (`orderWorks`), or every work for a lone `@`. */
	async getSuggestions(context: EditorSuggestContext): Promise<Entry[]> {
		const search = prepareSimpleSearch(context.query);
		const found: { entry: Entry; score: number }[] = [];
		for (const entry of await worksToSuggest(this.host)) {
			const match = context.query === '' ? { score: 0 } : search(workText(entry));
			if (match) found.push({ entry, score: match.score });
		}
		return orderWorks(context.query, found);
	}

	renderSuggestion(entry: Entry, el: HTMLElement): void {
		drawWork(entry, el);
	}

	selectSuggestion(entry: Entry): void {
		const context = this.context;
		if (!context) return;
		const cited = citationFor(this.host, entry.key, this.author, this.page, context.file?.path ?? '');
		context.editor.replaceRange(cited, context.start, context.end);
		context.editor.setCursor({ line: context.start.line, ch: context.start.ch + cited.length });
	}
}
