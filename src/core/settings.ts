// Settings are addresses, not opinions: where pandoc is, which bibliography,
// which property holds a key, which style and Word template, and pandoc
// arguments of your own. How a note becomes a document is the product and
// stays in code.

import { ANOTHER_STYLE } from 'obsidian-citation-core';

/**
 * Stamped on every save, and bumped when a saved key is renamed or its meaning
 * changes. Here from the start because it is the one thing that cannot be added
 * afterwards: by then the data is already on disk unlabelled.
 */
export const SETTINGS_VERSION = 1;

/** Where Due Credit's settings are, for the core's messages about pandoc and a style. */
export const SETTINGS = 'Settings → Due Credit';

export interface Settings {
	version: number;
	/** The pandoc executable: `pandoc`, found on the PATH, or a full path. */
	pandocPath: string;
	/**
	 * The folder the last export was saved in, empty until there is one, where
	 * the save dialog opens next. Remembered rather than set: the tab doesn't
	 * show it.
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
	 * The frontmatter property holding a paper note's citation key. A link to a
	 * note with one cites that key, whatever the note is called. Paper Trail
	 * writes `citekey`.
	 */
	keyProperty: string;
	/**
	 * Citation style: the name of one Zotero has installed (`apa`), or a path to
	 * a `.csl` file. Empty is pandoc's built-in Chicago author-date. A note's
	 * `csl` property wins.
	 */
	csl: string;
	/**
	 * A `.docx` whose styles a Word export takes, pandoc's reference document:
	 * a path the way the bibliography's is. Empty is pandoc's own styles. A
	 * note's `reference-doc` property wins.
	 */
	referenceDoc: string;
	/**
	 * Pandoc arguments of your own, added to every export, as `splitArgs` reads
	 * them. Empty adds none.
	 */
	extraArgs: string;
	/**
	 * Whether typing `@` opens the list of works to cite. Off for someone who
	 * writes `@` for other things, like handles or pandoc's own `@key`.
	 */
	citeOnAt: boolean;
	/**
	 * Whether a citation shows the way it reads, like (Jacobs, 2024), in Live
	 * Preview and Reading view. Only shown: the note keeps its links.
	 */
	showCitations: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
	version: SETTINGS_VERSION,
	pandocPath: 'pandoc',
	lastFolder: '',
	bibliography: 'Literature/library.bib',
	keyProperty: 'citekey',
	csl: '',
	referenceDoc: '',
	extraArgs: '',
	citeOnAt: true,
	showCitations: true,
};

function text(value: unknown): string | undefined {
	return typeof value === 'string' ? value.trim() : undefined;
}

/**
 * Settings from whatever was saved, built fresh from the names known here, so a
 * key nothing reads any more is dropped: 1.x's `outputFolder` and
 * `literatureFolder` go the first time 2.0.0 saves.
 *
 * Trimmed, because a stray space in a path is a silent miss. A blanked address
 * falls back to its default rather than pointing at nothing, except where
 * empty is an answer: no bibliography, the built-in style, pandoc's own Word
 * styles, no arguments of your own, and no export yet.
 */
export function loadSettings(data: unknown): Settings {
	const saved = (data ?? {}) as Record<string, unknown>;
	const address = (key: 'pandocPath' | 'keyProperty') => text(saved[key]) || DEFAULT_SETTINGS[key];
	const optional = (key: 'lastFolder' | 'bibliography' | 'csl' | 'referenceDoc' | 'extraArgs') => text(saved[key]) ?? DEFAULT_SETTINGS[key];

	return {
		version: SETTINGS_VERSION,
		pandocPath: address('pandocPath'),
		lastFolder: optional('lastFolder'),
		bibliography: optional('bibliography'),
		keyProperty: address('keyProperty'),
		// The list's Another .csl file… is a question, never a style.
		csl: optional('csl') === ANOTHER_STYLE ? DEFAULT_SETTINGS.csl : optional('csl'),
		referenceDoc: optional('referenceDoc'),
		extraArgs: optional('extraArgs'),
		citeOnAt: typeof saved.citeOnAt === 'boolean' ? saved.citeOnAt : DEFAULT_SETTINGS.citeOnAt,
		showCitations: typeof saved.showCitations === 'boolean' ? saved.showCitations : DEFAULT_SETTINGS.showCitations,
	};
}

/**
 * Where the save dialog opens: where the last export went, while that folder
 * is still there, and otherwise `documents`, your Documents folder as the
 * system knows it, which may be one moved into OneDrive.
 */
export function startFolder(settings: Settings, exists: (folder: string) => boolean, documents: string): string {
	return settings.lastFolder !== '' && exists(settings.lastFolder) ? settings.lastFolder : documents;
}

/**
 * The settings that change what Show citations as they read shows, in one
 * string to compare: pandoc, the bibliography, the key property, the style and
 * the switch itself. The folder an export saves doesn't.
 */
export function citationSettings(settings: Settings): string {
	const { pandocPath, bibliography, keyProperty, csl, showCitations } = settings;
	return JSON.stringify([pandocPath, bibliography, keyProperty, csl, showCitations]);
}
