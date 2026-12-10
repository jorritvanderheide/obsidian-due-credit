// Settings are addresses, not opinions: where pandoc is, where exports go,
// which bibliography and which style. How a note becomes a document is the
// product and stays in code.

import type { Format } from 'obsidian-citation-core';

/** Every format, to read a saved one by: a `Record` so the compiler says when the core's list changes. */
const KNOWN_FORMATS: Record<Format, true> = { docx: true, pdf: true, md: true, tex: true };

/**
 * Stamped on every save, and bumped when a saved key is renamed or its meaning
 * changes. Here from the start because it is the one thing that cannot be added
 * afterwards: by then the data is already on disk unlabelled.
 */
export const SETTINGS_VERSION = 1;

/** Where a note was exported to last, as what, and when the file was last written then. */
export interface LastExport {
	output: string;
	format: Format;
	/** The file's modified time right after the export, to tell when someone changed it since. */
	modified: number;
}

export interface Settings {
	version: number;
	/** The pandoc executable: a name found on the PATH, or a full path. */
	pandocPath: string;
	/**
	 * Where the save dialog opens until you have exported something, outside the
	 * vault by default. `~` is your home folder.
	 */
	outputFolder: string;
	/**
	 * The folder the last export was saved in, empty until there is one.
	 * Remembered rather than set: the tab does not show it.
	 */
	lastFolder: string;
	/**
	 * The `.bib` file that decides which wikilinks are citations, kept current
	 * by Better BibTeX's auto-export: a path relative to the vault, or an
	 * absolute one or one starting with `~` outside it. Empty exports without
	 * citations: every wikilink becomes its words.
	 */
	bibliography: string;
	/**
	 * The folder in the vault that holds one note per paper. A link into it
	 * whose key the bibliography lacks is a citation about to be lost, and the
	 * export says so before it runs.
	 */
	literatureFolder: string;
	/**
	 * The frontmatter property holding a paper note's citation key. A link to a
	 * note with one cites that key, whatever the note is called. Paper Trail
	 * writes `citekey`.
	 */
	keyProperty: string;
	/**
	 * Citation style: the name of one Zotero has installed (`apa`), or a path to
	 * a `.csl` file. Empty is pandoc's built-in Chicago author-date.
	 */
	csl: string;
	/**
	 * A `.docx` whose styles a Word export takes, pandoc's reference document:
	 * a path the way the bibliography's is. Empty is pandoc's own styles.
	 */
	referenceDoc: string;
	/**
	 * Pandoc arguments of your own, added to every export, as `splitArgs` reads
	 * them. Empty adds none.
	 */
	extraArgs: string;
	/**
	 * The last export of each note, by the note's path, for Export again.
	 * Remembered rather than set: the tab does not show it.
	 */
	exports: Record<string, LastExport>;
}

export const DEFAULT_SETTINGS: Settings = {
	version: SETTINGS_VERSION,
	pandocPath: 'pandoc',
	outputFolder: '~/Documents',
	lastFolder: '',
	bibliography: 'Literature/library.bib',
	literatureFolder: 'Literature',
	keyProperty: 'citekey',
	csl: '',
	referenceDoc: '',
	extraArgs: '',
	exports: {},
};

function text(value: unknown): string | undefined {
	return typeof value === 'string' ? value.trim() : undefined;
}

/**
 * Settings from whatever was saved, built fresh from the names known here so a
 * key nothing reads any more is dropped.
 *
 * Trimmed, because a stray space in a path is a silent miss. A blanked address
 * falls back to its default rather than pointing at nothing, except where
 * empty is an answer: no bibliography, the built-in style, pandoc's own Word
 * styles, no arguments of your own, and no export yet.
 */
export function loadSettings(data: unknown): Settings {
	const saved = (data ?? {}) as Record<string, unknown>;
	const address = (key: 'pandocPath' | 'outputFolder' | 'literatureFolder' | 'keyProperty') => text(saved[key]) || DEFAULT_SETTINGS[key];
	const optional = (key: 'lastFolder' | 'bibliography' | 'csl' | 'referenceDoc' | 'extraArgs') => text(saved[key]) ?? DEFAULT_SETTINGS[key];

	return {
		version: SETTINGS_VERSION,
		pandocPath: address('pandocPath'),
		outputFolder: address('outputFolder'),
		lastFolder: optional('lastFolder'),
		bibliography: optional('bibliography'),
		literatureFolder: address('literatureFolder'),
		keyProperty: address('keyProperty'),
		csl: optional('csl'),
		referenceDoc: optional('referenceDoc'),
		extraArgs: optional('extraArgs'),
		exports: lastExports(saved.exports),
	};
}

/** The last exports as saved, each one whole: a file's path, a format there is, and a time. */
function lastExports(value: unknown): Record<string, LastExport> {
	if (value === null || typeof value !== 'object') return {};
	const exports: Record<string, LastExport> = {};
	for (const [note, last] of Object.entries(value as Record<string, unknown>)) {
		if (last === null || typeof last !== 'object') continue;
		const { output, format, modified } = last as Record<string, unknown>;
		if (typeof output === 'string' && output !== '' && typeof format === 'string' && format in KNOWN_FORMATS && typeof modified === 'number') {
			exports[note] = { output, format: format as Format, modified };
		}
	}
	return exports;
}

/** The last exports after a note moved from `from` to `to`, or a folder did: a note keeps its file. */
export function movedExports(exports: Record<string, LastExport>, from: string, to: string): Record<string, LastExport> {
	const moved: Record<string, LastExport> = {};
	for (const [note, last] of Object.entries(exports)) {
		const path = note === from ? to : note.startsWith(`${from}/`) ? to + note.slice(from.length) : note;
		moved[path] = last;
	}
	return moved;
}

/** The last exports after a note, or a folder of notes, was deleted. */
export function deletedExports(exports: Record<string, LastExport>, path: string): Record<string, LastExport> {
	return Object.fromEntries(Object.entries(exports).filter(([note]) => note !== path && !note.startsWith(`${path}/`)));
}

/**
 * Where the save dialog opens: where the last export went, while that folder
 * is still there, and otherwise the output folder.
 */
export function startFolder(settings: Settings, exists: (folder: string) => boolean): string {
	return settings.lastFolder !== '' && exists(settings.lastFolder) ? settings.lastFolder : settings.outputFolder;
}
