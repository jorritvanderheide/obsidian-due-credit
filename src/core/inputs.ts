// What an export uses: the bibliography, the citation style and Word
// template, from the settings or the note, your Pandoc arguments, and the PDF
// engine. Every rule for choosing them is here, so the export only acts on
// the answer, and each rule has a test.
import { isBibFile, missingBibliography, missingStyle, settingPath, stylePath, type Lost } from 'obsidian-citation-core';
import { bibliographiesIn, refused, splitArgs, withoutCitationCommands } from './arguments';
import { pdfEngineIn, propertiesOf, type Format } from './formats';
import { SETTINGS, type Settings } from './settings';

/**
 * The citation style and Word template a note asks for in its properties,
 * `csl` and `reference-doc`, as pandoc and Zettlr call them, or null for
 * each it doesn't: a chapter for a supervisor in one style, a paper for a
 * journal in another, with the journal's template. Only text counts.
 */
export function noteOverrides(frontmatter: unknown): { csl: string | null; referenceDoc: string | null } {
	const properties = propertiesOf(frontmatter);
	const text = (value: unknown) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);
	return { csl: text(properties.csl), referenceDoc: text(properties['reference-doc']) };
}

/**
 * Where the citation style a note's `csl` property names is: a bare name
 * among the styles Zotero has installed, as for the setting, and a path from
 * the vault, as a Word template's is, so `Styles/journal.csl` works.
 */
export function noteStylePath(value: string, vault: string, home: string): string {
	return /[/\\]/.test(value) ? settingPath(value, vault, home) : stylePath(value, home);
}

/** What to say when the file a note's property names isn't there: its `csl` or its `reference-doc`. */
export function missingNoteFile(property: 'csl' | 'reference-doc', path: string): string {
	const what = property === 'csl' ? 'citation style' : 'Word template';
	const setting = property === 'csl' ? 'Citation style' : 'Word template';
	return `This note's ${property} property asks for a ${what} at ${path}, and there's no file there. Fix the property, or take it out to use Settings → Due Credit → ${setting}.`;
}

/**
 * Which PDF engine to run: yours, when your arguments name one; otherwise
 * xelatex, or typst on a computer without TeX, which is a small program
 * where a TeX distribution is gigabytes; or none, when neither is there.
 * `onPath` says where a program is, or null.
 */
export function choosePdfEngine(extra: string[], onPath: (name: string) => string | null): { kind: 'yours' } | { kind: 'found'; engine: 'xelatex' | 'typst' } | { kind: 'none' } {
	if (pdfEngineIn(extra) !== null) return { kind: 'yours' };
	if (onPath('xelatex') !== null) return { kind: 'found', engine: 'xelatex' };
	if (onPath('typst') !== null) return { kind: 'found', engine: 'typst' };
	return { kind: 'none' };
}

/**
 * Whether a citation style is given as a web address, which pandoc would
 * download: Due Credit goes online for nothing, as its disclosure says.
 */
export function isWebAddress(value: string): boolean {
	return /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
}

/** What to say about a citation style that `isWebAddress`. */
export function webStyle(note: boolean): string {
	if (note) return "This note's csl property is a web address, and Due Credit doesn't download anything. Install the style in Zotero and use its name, or download the .csl file and give its path.";
	return "Settings → Due Credit → Citation style is a web address, and Due Credit doesn't download anything. Install the style in Zotero, then pick it in the list.";
}

/**
 * What's wrong with the bibliography a setting names, or null when nothing
 * is: a file of another kind, from which no key is read, or none at all.
 * The export, Insert citation and the settings tab all say it the same way.
 */
export function bibliographyProblem(path: string, exists: (path: string) => boolean): string | null {
	if (!isBibFile(path)) {
		const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
		return `Due Credit reads a .bib file, and ${name} isn't one, so no link would become a citation. Point Settings → Due Credit → Bibliography at Better BibTeX's .bib export.`;
	}
	return exists(path) ? null : missingBibliography(path, 'export');
}

/** What an export uses, once every file it needs is there. */
export interface ExportInputs {
	bibliography: string | null;
	csl: string | null;
	referenceDoc: string | null;
	/** Your Pandoc arguments, none of them refused, and without LaTeX's citation commands. */
	extra: string[];
	/**
	 * Every bibliography pandoc gets, the setting's and any under your Pandoc
	 * arguments, each a .bib that's there, for the export to read the keys
	 * of. With one, every lost citation is worth a word.
	 */
	bibliographies: string[];
	/** The PDF engine when your arguments name none; unset for Word and Markdown, and for an engine of yours. */
	pdfEngine?: 'xelatex' | 'typst';
}

/** Where an export looks: the vault, your home folder, whether a file is there, and where a program is. */
export interface Where {
	vault: string;
	home: string;
	exists: (path: string) => boolean;
	onPath: (name: string) => string | null;
}

/** What an export says, and the settings tab, when no PDF engine is found: the fix is outside Due Credit, so both say it. */
export const NO_PDF_ENGINE = "A PDF needs xelatex, which comes with a TeX distribution, or typst, and Due Credit can't find either. Install one, and restart Obsidian so it sees it. Word and Markdown work without them.";

/**
 * What an export of `format` uses, or what's wrong, before anything slow
 * happens. A note's own `csl` and `reference-doc` win over the settings, for
 * that export only, and a Word template is for Word. The bibliography has to
 * be a `.bib` that's there. A PDF takes the engine your arguments name, or
 * xelatex, or typst.
 */
export function exportInputs(
	format: Format,
	settings: Pick<Settings, 'bibliography' | 'csl' | 'referenceDoc' | 'extraArgs'>,
	frontmatter: unknown,
	where: Where,
): ExportInputs | { problem: string } {
	const { vault, home, exists, onPath } = where;
	const bibliography = settings.bibliography ? settingPath(settings.bibliography, vault, home) : null;
	const wrong = bibliography === null ? null : bibliographyProblem(bibliography, exists);
	if (wrong !== null) return { problem: wrong };

	const own = noteOverrides(frontmatter);
	let referenceDoc: string | null = null;
	if (format === 'docx' && own.referenceDoc !== null) {
		referenceDoc = settingPath(own.referenceDoc, vault, home);
		if (!exists(referenceDoc)) return { problem: missingNoteFile('reference-doc', referenceDoc) };
	} else if (format === 'docx' && settings.referenceDoc) {
		referenceDoc = settingPath(settings.referenceDoc, vault, home);
		if (!exists(referenceDoc)) {
			return { problem: `There's no Word template at ${referenceDoc}. Point the Word template setting at a .docx file, or clear it to use pandoc's own styles.` };
		}
	}
	let csl: string | null = null;
	const style = own.csl ?? (settings.csl || null);
	if (style !== null && isWebAddress(style)) {
		return { problem: webStyle(own.csl !== null) };
	}
	if (own.csl !== null) {
		csl = noteStylePath(own.csl, vault, home);
		if (!exists(csl)) return { problem: missingNoteFile('csl', csl) };
	} else if (settings.csl) {
		csl = noteStylePath(settings.csl, vault, home);
		if (!exists(csl)) return { problem: missingStyle(csl, SETTINGS) };
	}

	const extra = withoutCitationCommands(splitArgs(settings.extraArgs, home));
	const refusal = refused(extra);
	if (refusal) {
		return { problem: `Your Pandoc arguments include ${refusal.arg}, which Due Credit can't pass on to pandoc, because ${refusal.why}. Take it out of Pandoc arguments in Settings → Due Credit.` };
	}
	// One under your arguments counts as the setting's does: the filter reads
	// keys only from a .bib, so another kind would lose every link to it.
	const yours = bibliographiesIn(extra, bibliography !== null).map((value) => settingPath(value, vault, home));
	const other = yours.find((path) => !isBibFile(path));
	if (other !== undefined) {
		return { problem: `Your Pandoc arguments give ${other} as a bibliography, and Due Credit reads keys only from a .bib file, so no link to a paper in it would become a citation. Use Better BibTeX's .bib export there instead.` };
	}
	const gone = yours.find((path) => !exists(path));
	if (gone !== undefined) {
		return { problem: `Your Pandoc arguments give ${gone} as a bibliography, and there's no file there. Fix the path, or take it out of Pandoc arguments in Settings → Due Credit.` };
	}
	const bibliographies = [...(bibliography === null ? [] : [bibliography]), ...yours];
	if (format !== 'pdf') return { bibliography, csl, referenceDoc, extra, bibliographies };
	const engine = choosePdfEngine(extra, onPath);
	if (engine.kind === 'none') return { problem: NO_PDF_ENGINE };
	return { bibliography, csl, referenceDoc, extra, bibliographies, ...(engine.kind === 'found' ? { pdfEngine: engine.engine } : {}) };
}

/**
 * What showing a note's citations as they read uses: an export's inputs, as
 * Markdown and without your Pandoc arguments, since a run there makes a
 * citation's words and not a document. Or what's wrong, and whether to say so
 * in a notice: a problem with a setting the settings tab says already, and one
 * with the note's own `csl`, nothing else does.
 */
export function citationInputs(
	settings: Pick<Settings, 'bibliography' | 'csl' | 'referenceDoc' | 'extraArgs'>,
	frontmatter: unknown,
	where: Where,
): ExportInputs | { problem: string; tell: boolean } {
	const own = { ...settings, extraArgs: '' };
	const inputs = exportInputs('md', own, frontmatter, where);
	if (!('problem' in inputs)) return inputs;
	return { problem: inputs.problem, tell: !('problem' in exportInputs('md', own, undefined, where)) };
}

/**
 * How many citations an export asks about before it goes on: every link
 * about to come out as plain text, as the check reports them, whenever there's
 * a bibliography, so an empty one can't lose them all without a word. Without
 * any, every link is meant as its words, and none is asked about.
 */
export function lostToAsk(inputs: Pick<ExportInputs, 'bibliographies'>, lost: Lost): number {
	return inputs.bibliographies.length === 0 ? 0 : lost.papers.length + lost.unresolved.length;
}
