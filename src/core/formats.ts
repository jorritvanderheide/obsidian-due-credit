// The formats Due Credit exports to, the metadata a document gets, and
// pandoc's arguments for each format: the core's reading of a note, then the
// format, your arguments and citeproc. A PDF gets Open Sans, A4 and
// left-aligned text, through LaTeX or typst.
import { citingArgs, readingArgs, type Reading } from 'obsidian-citation-core';

export type Format = 'docx' | 'pdf' | 'md';

export const FORMATS: Record<Format, { name: string; extension: string }> = {
	docx: { name: 'Word', extension: 'docx' },
	pdf: { name: 'PDF', extension: 'pdf' },
	md: { name: 'Markdown', extension: 'md' },
};

/**
 * Markdown has no title block of its own, so the title goes on top as a
 * heading. Only the title: the rest of the metadata, and the bibliography's
 * path on your disk with it, stays out of text meant for pasting elsewhere.
 * `withFiles` writes it next to the core's files as `markdown.template`.
 */
export const MARKDOWN_TEMPLATE = '$if(title)$# $title$\n\n$endif$$body$\n';

/**
 * The frontmatter keys pandoc makes something of, and the only ones passed on.
 *
 * Not the whole frontmatter: the Word writer keeps every key it does not know
 * as a custom document property, so tags, reading states and whatever else
 * organises the vault would travel inside the file you send a supervisor.
 */
/** A note's properties as Obsidian read them, or none when they aren't a set of keys. */
export function propertiesOf(frontmatter: unknown): Record<string, unknown> {
	return frontmatter !== null && typeof frontmatter === 'object' ? (frontmatter as Record<string, unknown>) : {};
}

const DOCUMENT_KEYS = ['subtitle', 'author', 'date', 'abstract', 'keywords', 'lang', 'reference-section-title'];

/**
 * The document's metadata, from the note.
 *
 * The title is the note's leading H1 when it has one, because that is the title
 * the note shows; then a `title` property; then the file name, which is what
 * Obsidian shows when there is neither. A reference list is headed References,
 * or Bibliography under a style that cites in footnotes, as Chicago's notes
 * and MHRA call it, unless the note says otherwise, for a note in another
 * language.
 */
export function documentMetadata(frontmatter: unknown, heading: string | null, name: string, noteStyle: boolean): Record<string, unknown> {
	const properties = propertiesOf(frontmatter);
	const property = typeof properties.title === 'string' ? properties.title.trim() : '';

	const metadata: Record<string, unknown> = {
		title: heading ?? (property || name),
		'reference-section-title': noteStyle ? 'Bibliography' : 'References',
	};
	for (const key of DOCUMENT_KEYS) {
		if (properties[key] !== undefined && properties[key] !== null) metadata[key] = properties[key];
	}
	return metadata;
}

/** One export: the core's reading of the note, and what this format and citeproc need. */
export interface Run extends Reading {
	/** The filter that clears the bibliography's and the style's paths after citeproc, on disk. */
	afterCiteproc: string;
	/** `MARKDOWN_TEMPLATE`, on disk. */
	template: string;
	/** The folder holding Open Sans, on disk. */
	fonts: string;
	/** A `.csl` file, or null for pandoc's built-in style. */
	csl: string | null;
	/** The Word template, on disk, or null for pandoc's own styles. */
	referenceDoc: string | null;
	/** Pandoc arguments of your own, from `splitArgs`, none of them `refused`. */
	extra: string[];
	/**
	 * The PDF engine when your arguments name none: xelatex, or typst for a
	 * computer without TeX. Unset is xelatex.
	 */
	pdfEngine?: 'xelatex' | 'typst';
	output: string;
}

/**
 * Pandoc's arguments for one format: the note read as every run reads it
 * (the core's `readingArgs`), then what the format needs.
 *
 * The order matters: pandoc runs filters and citeproc in the order they are
 * given, and citeproc can only resolve citations the filter has already made.
 *
 * - Every format renders citations and a reference list with citeproc, in
 *   the chosen style.
 * - Markdown has its title as a heading on top, and every other heading,
 *   References too, a level under it. Shifted by pandoc rather than in
 *   `liftHeadings`, because citeproc adds References after the note is read.
 */
export function pandocArgs(format: Format, run: Run): string[] {
	const args = readingArgs(run);
	if (format === 'docx' && run.referenceDoc) args.push(`--reference-doc=${run.referenceDoc}`);
	if (format === 'pdf') {
		// xelatex rather than pandoc's default pdflatex, which stops at any
		// Unicode character its input encoding has not been set up for, or
		// typst. An engine of yours replaces it.
		const own = pdfEngineIn(run.extra);
		const engine = own ?? run.pdfEngine ?? 'xelatex';
		if (own === null) args.push(`--pdf-engine=${engine}`);
		if (engine === 'typst') args.push(...typstLook(run));
		if (LATEX_ENGINES.has(engine)) args.push(...latexLook(run));
	}
	if (format === 'md') {
		// Text for pasting elsewhere, so none of pandoc's own syntax: no `{=html}`
		// or `{#id .class}`, no divs or spans. Highlights as Obsidian writes them.
		args.push('--to=markdown+mark-bracketed_spans-fenced_divs-native_divs-native_spans-raw_html-raw_attribute-header_attributes');
		args.push('--standalone', `--template=${run.template}`, '--shift-heading-level-by=1');
	}

	// Yours after these, so an option of yours wins over its default here, and
	// before citeproc, so a filter of yours, such as pandoc-crossref, runs where
	// it has to: after these filters and before citations are rendered.
	args.push(...run.extra);
	args.push(...citingArgs(run));

	args.push(`--output=${run.output}`);
	return args;
}

const RAGGED_FOOTNOTES = '\\makeatletter\\AtBeginDocument{\\let\\dc@makefntext\\@makefntext\\renewcommand\\@makefntext[1]{\\dc@makefntext{\\raggedright#1}}}\\makeatother';

/** The PDF engines that are LaTeX, which the LaTeX lines in `latexLook` are for. */
const LATEX_ENGINES = new Set(['xelatex', 'lualatex', 'pdflatex', 'latexmk', 'tectonic']);

/**
 * The PDF engine your arguments name, `--pdf-engine=typst` or a path to
 * one, by its name, or null. The last one counts, as for pandoc.
 */
export function pdfEngineIn(extra: string[]): string | null {
	let engine: string | null = null;
	extra.forEach((arg, i) => {
		const value = arg.startsWith('--pdf-engine=') ? arg.slice('--pdf-engine='.length) : arg === '--pdf-engine' ? (extra[i + 1] ?? null) : null;
		if (value !== null) engine = value.replace(/\\/g, '/').split('/').pop()?.replace(/\.exe$/i, '').toLowerCase() ?? value;
	});
	return engine;
}

/** How a PDF looks through LaTeX. */
function latexLook(run: Pick<Run, 'extra' | 'fonts'>): string[] {
	const args: string[] = [];
	// Open Sans rather than LaTeX's Latin Modern, whose hairline strokes look
	// grey and soft on a screen. Bundled, because few machines have it and
	// xelatex stops at a font it cannot find. A font of yours replaces it.
	if (!setsVariable(run.extra, 'mainfont')) args.push(...openSans(run.fonts));
	// A4, the paper nearly everywhere but North America, where pandoc's
	// LaTeX leaves it at the class's letter. A size of yours replaces it.
	if (!setsVariable(run.extra, 'papersize')) args.push('--variable=papersize=a4');
	// Left-aligned, where justifying stretches the spaces and hyphenates, and
	// one space after a full stop or colon, where LaTeX puts a wider one.
	// Footnotes too, which LaTeX resets to justified: in the command that sets
	// each one, and only once the document begins, since footnotehyper, which
	// pandoc loads for a table, reads that command then and stops at any
	// other than its class's.
	args.push('--variable=header-includes=\\frenchspacing', '--variable=header-includes=\\raggedright', `--variable=header-includes=${RAGGED_FOOTNOTES}`);
	return args;
}

/**
 * How a PDF looks through typst, as near as it gets to LaTeX's: Open Sans,
 * from the folder it was written to, and A4. Typst sets text left-aligned,
 * with one space after a full stop, by itself. LaTeX's lines would go into
 * its document as they are, so none of them.
 */
function typstLook(run: Pick<Run, 'extra' | 'fonts'>): string[] {
	const args: string[] = [];
	if (!setsVariable(run.extra, 'mainfont')) args.push('--variable=mainfont=Open Sans', `--pdf-engine-opt=--font-path=${run.fonts}`);
	if (!setsVariable(run.extra, 'papersize')) args.push('--variable=papersize=a4');
	return args;
}

/**
 * Open Sans from `folder`, through fontspec. The path is written with forward
 * slashes, which TeX reads on Windows too, and detokenized, so a `~` in it, as
 * in a Windows short name, stays a character.
 */
function openSans(folder: string): string[] {
	const path = folder.replace(/\\/g, '/').replace(/\/?$/, '/');
	const options = [`Path={\\detokenize{${path}}}`, 'Extension=.ttf', 'UprightFont=*-Regular', 'ItalicFont=*-Italic', 'BoldFont=*-Bold', 'BoldItalicFont=*-BoldItalic'];
	return ['--variable=mainfont=OpenSans', ...options.map((option) => `--variable=mainfontoptions=${option}`)];
}

/**
 * Whether your own arguments set a template variable, such as the main font.
 * Pandoc's variables override its metadata, so a default here would win over
 * your `-M mainfont`, and join your `-V mainfont` as a list.
 */
function setsVariable(extra: string[], name: string): boolean {
	const value = new RegExp(`^${name}[=:]`);
	const option = new RegExp(`^(-V|-M|--variable=|--metadata=)${name}[=:]`);
	return extra.some((arg, i) => option.test(arg) || (value.test(arg) && ['-V', '-M', '--variable', '--metadata'].includes(extra[i - 1] ?? '')));
}
