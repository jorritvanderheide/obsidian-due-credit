// Insert citation, Add page to citation and typing @: a work from the
// bibliography, written where the cursor is, in the forms the core writes. The
// works come from the same `.bib` an export cites from, so whatever can be
// picked can be cited. Nothing here talks to Zotero.
import { readFile, stat } from 'fs/promises';
import { homedir } from 'os';
import { FileSystemAdapter, MarkdownView, Notice, type App } from 'obsidian';
import { bibliographyPaths, citationLink, linkAt, linkName, propertyKey, toggleAuthor, withPage, worksIn, type Entry } from 'obsidian-citation-core';
import { pickWork } from '../ui/citation-picker';
import { prompt } from '../ui/prompt';
import type { Context } from '../context';

/** The bibliographies as last read, kept while no file changed: a large one takes a moment to read. */
let read: { stamp: string; entries: Entry[] } | null = null;

/** The works in the bibliography, or why there are none to offer, which is empty when there's nothing to say. */
async function readWorks(context: Context): Promise<Entry[] | string> {
	const { app, settings } = context;
	const adapter = app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter)) return '';
	if (settings.bibliography === '') return 'Insert citation picks a paper from your bibliography, but no bibliography is set. Set its path in the Due Credit settings.';
	const paths = bibliographyPaths(settings.bibliography, adapter.getBasePath(), homedir());
	const stamps: string[] = [];
	for (const path of paths) {
		try {
			stamps.push(`${path}\n${(await stat(path)).mtimeMs}`);
		} catch {
			return `There's no bibliography at ${path}. Point the Bibliography setting at your Better BibTeX export.`;
		}
	}
	const stamp = stamps.join('\n');
	if (read?.stamp !== stamp) read = { stamp, entries: worksIn(await Promise.all(paths.map(async (path) => ({ path, text: await readFile(path, 'utf8') })))) };
	if (read.entries.length === 0) return `There's nothing to cite in ${paths.join(' or ')} yet. Once Better BibTeX exports a paper to it, you can pick it here.`;
	return read.entries;
}

/** The works in the bibliography, or null, having said why, when there are none to offer. */
async function works(context: Context): Promise<Entry[] | null> {
	const found = await readWorks(context);
	if (typeof found !== 'string') return found;
	if (found !== '') new Notice(found);
	return null;
}

/**
 * The works to offer after an `@`, or none, without a word about why: an `@`
 * turns up in plenty of other writing, and a notice on each one would be
 * noise. Insert citation is where a missing bibliography is explained.
 */
export async function worksToSuggest(context: Context): Promise<Entry[]> {
	try {
		const found = await readWorks(context);
		return typeof found === 'string' ? [] : found;
	} catch {
		return [];
	}
}

/**
 * What a citation of the key links to: the paper's note by its name, when a
 * note has the key in the citation key property, so the link resolves in the
 * vault; otherwise the key, which cites just the same.
 */
function targetOf(app: App, key: string, property: string): string {
	const note = app.vault.getMarkdownFiles().find((file) => propertyKey(app.metadataCache.getFileCache(file)?.frontmatter, property) === key);
	return note?.basename ?? key;
}

/** The citation of a work, the link Insert citation writes for it, with the author or without, and the page typed, if any. */
export function citationFor(context: Context, key: string, author: boolean, page: string): string {
	return citationLink(targetOf(context.app, key, context.settings.keyProperty), page, author);
}

function askPage(app: App, name: string, cta: string): Promise<string | null> {
	return prompt(app, `Page in ${name}`, '4, or ch. 3', cta);
}

export async function insertCitation(context: Context): Promise<void> {
	const { app } = context;
	if (!app.workspace.getActiveViewOfType(MarkdownView)) {
		new Notice('Open a note and put the cursor where the citation should go.');
		return;
	}
	const entries = await works(context);
	if (entries === null) return;
	const picked = await pickWork(app, entries);
	if (picked === null) return;

	const target = targetOf(app, picked.entry.key, context.settings.keyProperty);
	// Dismissing the page question cancels the citation, as Escape does
	// anywhere: a citation without the page you meant is a quiet mistake.
	let page = '';
	if (picked.withPage) {
		const typed = await askPage(app, target, 'Cite');
		if (typed === null) return;
		page = typed;
	}

	// The editor after the picker closed, not before: the cursor may have moved.
	const cited = citationLink(target, page);
	const editor = app.workspace.getActiveViewOfType(MarkdownView)?.editor;
	if (!editor) {
		new Notice(`There's no open note to put it in. The citation was: ${cited}`);
		return;
	}
	editor.replaceSelection(cited);
}

/**
 * Put a page on the citation at the cursor, or just before it, where
 * Obsidian's own `[[` leaves the cursor: adding a page there otherwise means
 * typing the key again.
 */
export async function addPage(context: Context): Promise<void> {
	const { app } = context;
	const editor = app.workspace.getActiveViewOfType(MarkdownView)?.editor;
	if (!editor) {
		new Notice('Open a note and put the cursor on a citation.');
		return;
	}
	const cursor = editor.getCursor();
	const link = linkAt(editor.getLine(cursor.line), cursor.ch);
	if (!link) {
		new Notice('Put the cursor on a citation, or just after one, like [[key]].');
		return;
	}
	const before = editor.getLine(cursor.line).slice(link.from, link.to);
	const page = await askPage(app, linkName(link), 'Add page');
	if (page === null) return;

	// The note can change while the question is open, and replacing a range
	// that now holds other words would overwrite them.
	if (editor.getLine(cursor.line).slice(link.from, link.to) !== before) {
		new Notice('The note changed while you were typing the page, so Due Credit left the citation as it was. Please try again.');
		return;
	}
	editor.replaceRange(withPage(link, page), { line: cursor.line, ch: link.from }, { line: cursor.line, ch: link.to });
}

/**
 * Leave the author out of the citation at the cursor, for a sentence that
 * names them already, or name them again: "Marsh (2024) argues" rather than
 * "Marsh (Marsh 2024) argues".
 */
export function toggleAuthorAt(context: Context): void {
	const editor = context.app.workspace.getActiveViewOfType(MarkdownView)?.editor;
	if (!editor) {
		new Notice('Open a note and put the cursor on a citation.');
		return;
	}
	const cursor = editor.getCursor();
	const link = linkAt(editor.getLine(cursor.line), cursor.ch);
	if (!link) {
		new Notice('Put the cursor on a citation, or just after one, like [[key]].');
		return;
	}
	editor.replaceRange(toggleAuthor(link), { line: cursor.line, ch: link.from }, { line: cursor.line, ch: link.to });
}
