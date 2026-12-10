// Export a note: read it, make it pandoc's markdown, check its citations, and
// run pandoc. Every decision is the core's; this wires it to Obsidian.
import { existsSync, readFileSync, realpathSync } from 'fs';
import { readFile } from 'fs/promises';
import { homedir } from 'os';
import path, { basename, dirname, join } from 'path';
import { remote, shell } from 'electron';
import { FileSystemAdapter, MarkdownView, Notice, parseYaml, type TFile } from 'obsidian';
import {
	checkArgs,
	choosePdfEngine,
	expandHome,
	ExportError,
	findOnPath,
	FORMATS,
	inputFiles,
	insideVault,
	isBibFile,
	lineBreaks,
	lostCitations,
	missingBibliography,
	missingNoteFile,
	missingStyle,
	nearKey,
	noteOverrides,
	noteStyle,
	noteStylePath,
	pandocArgs,
	pandocFor,
	prepare,
	refused,
	runCheck,
	settingPath,
	splitArgs,
	splitFrontmatter,
	stylePath,
	withExtension,
	withFiles,
	type Format,
	type Lost,
	type Vault,
} from 'obsidian-citation-core';
import { startFolder } from '../core/settings';
import { confirm } from '../ui/confirm';
import type { Context } from '../context';

/** Where pandoc's path is set, for the core's messages. */
const SETTINGS = 'Settings → Due Credit';

export async function exportNote(context: Context, file: TFile, format: Format): Promise<void> {
	const { app, settings } = context;
	const adapter = app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter)) throw new ExportError('Exporting needs the desktop app.');
	const vault = adapter.getBasePath();
	const home = homedir();

	// The editor rather than the file when the note is open, since the file
	// can be a couple of seconds behind what you just typed.
	const current = async () => {
		const view = app.workspace.getActiveViewOfType(MarkdownView);
		return view?.file === file ? view.editor.getValue() : await app.vault.read(file);
	};
	// Not exported without them: the author and date would go missing without a word.
	const properties = (yaml: string): unknown => {
		try {
			return parseYaml(yaml) as unknown;
		} catch {
			throw new ExportError(`The properties of ${file.basename} have a mistake in them, so Due Credit can't export it. Open the note in source mode, where Obsidian shows what's wrong.`);
		}
	};

	// Every file the export needs is there, before anything slow happens.
	const bibliography = settings.bibliography ? settingPath(settings.bibliography, vault, home) : null;
	if (bibliography !== null && !existsSync(bibliography)) throw new ExportError(missingBibliography(bibliography, 'export'));
	if (bibliography !== null && !isBibFile(bibliography)) {
		throw new ExportError(`Due Credit reads a .bib file, and ${basename(bibliography)} isn't one, so no link would become a citation. Point the Bibliography setting at Better BibTeX's .bib export.`);
	}
	// A style or Word template the note asks for wins over the settings', for
	// this export only.
	const { yaml } = splitFrontmatter(await current());
	const own = noteOverrides(yaml === null ? null : properties(yaml));
	let referenceDoc: string | null = null;
	if (format === 'docx' && own.referenceDoc !== null) {
		referenceDoc = settingPath(own.referenceDoc, vault, home);
		if (!existsSync(referenceDoc)) throw new ExportError(missingNoteFile('reference-doc', referenceDoc, 'Word template'));
	} else if (format === 'docx' && settings.referenceDoc) {
		referenceDoc = settingPath(settings.referenceDoc, vault, home);
		if (!existsSync(referenceDoc)) {
			throw new ExportError(`There's no Word template at ${referenceDoc}. Point the Word template setting at a .docx file, or clear it to use pandoc's own styles.`);
		}
	}
	let csl: string | null = null;
	if (own.csl !== null) {
		csl = noteStylePath(own.csl, vault, home);
		if (!existsSync(csl)) throw new ExportError(missingNoteFile('csl', csl, 'Citation style'));
	} else if (settings.csl) {
		csl = stylePath(settings.csl, home);
		if (!existsSync(csl)) throw new ExportError(missingStyle(csl));
	}

	// Arguments of your own, except what Due Credit decides.
	const extra = splitArgs(settings.extraArgs, home);
	const refusal = refused(extra);
	if (refusal) {
		throw new ExportError(`Your Pandoc arguments include ${refusal.arg}, which Due Credit can't pass on to pandoc, because ${refusal.why}. Take it out of Pandoc arguments in ${SETTINGS}.`);
	}
	// xelatex, or typst on a computer without TeX, unless your arguments name an engine.
	let pdfEngine: 'xelatex' | 'typst' | undefined;
	if (format === 'pdf') {
		const choice = choosePdfEngine(extra, (name) => findOnPath(name, process.env, path, existsSync));
		if (choice.kind === 'none') {
			throw new ExportError("A PDF needs xelatex, which comes with a TeX distribution, or typst, and Due Credit can't find either. Install one, and restart Obsidian so it sees it. Word and Markdown work without them.");
		}
		if (choice.kind === 'found') pdfEngine = choice.engine;
	}

	const pandoc = await pandocFor(settings.pandocPath, vault, SETTINGS);
	// Once a session, for a pandoc that turns some citations into text.
	if (pandoc.notice) new Notice(pandoc.notice, 0);
	// No file of yours that pandoc would read in place of the note.
	const inputs = extra.length > 0 ? inputFiles(await pandoc.dumpArgs(extra)) : [];
	if (inputs.length > 0) {
		throw new ExportError(`Your Pandoc arguments include ${inputs.join(', ')}, which pandoc would export instead of the note. Make it an option's value, or leave it out.`);
	}

	const text = await current();
	const lookup: Vault = {
		resolve: (linkpath) => {
			const dest = app.metadataCache.getFirstLinkpathDest(linkpath, file.path);
			if (!dest) return null;
			return { path: dest.path, file: adapter.getFullPath(dest.path), frontmatter: app.metadataCache.getFileCache(dest)?.frontmatter };
		},
		// An embedded note, from disk, and never the note itself: Obsidian
		// shows nothing for a note that embeds itself.
		read: (notePath) => {
			if (notePath === file.path) return null;
			try {
				return readFileSync(adapter.getFullPath(notePath), 'utf8');
			} catch {
				return null;
			}
		},
		parseYaml: properties,
	};
	const prepared = prepare(text, lookup, {
		name: file.basename,
		keyProperty: settings.keyProperty,
		noteStyle: csl !== null && noteStyle(await readFile(csl, 'utf8')),
	});

	let appConfig: unknown = null;
	try {
		appConfig = JSON.parse(await adapter.read(`${app.vault.configDir}/app.json`));
	} catch {
		// No app.json, or one that does not parse: Obsidian's defaults.
	}
	const reading = {
		bibliography,
		resourcePath: [vault, dirname(adapter.getFullPath(file.path))].join(path.delimiter),
		hardLineBreaks: lineBreaks(appConfig),
		extra,
	};

	// One folder of pandoc's files for the check and the export.
	const done = await withFiles(prepared, async (files) => {
		// The citations about to come out as plain text, as the filter itself
		// reports them. With no keys at all there is nothing to cite from.
		const report = await runCheck(pandoc, checkArgs({ ...files, ...reading, output: files.checked }), prepared.markdown, files.lost);
		const lost = lostCitations(report, prepared.linked);
		const count = lost.papers.length + lost.unresolved.length;
		if (report.keys.length > 0 && count > 0 && !(await confirmLost(context, lost, count, report.keys))) return null;

		const output = await askOutput(context, file, format, vault);
		if (output === null) return null;
		// A PDF takes seconds, and without this the command looks like it did nothing.
		const progress = new Notice(`Exporting ${basename(output)}…`, 0);
		try {
			const warnings = await pandoc.run(pandocArgs(format, { ...files, ...reading, csl, referenceDoc, pdfEngine, output }), prepared.markdown);
			return { output, warnings };
		} finally {
			progress.hide();
		}
	});
	if (done === null) return;

	settings.lastFolder = dirname(done.output);
	await context.saveSettings();
	exported(done.output, done.warnings);
}

/**
 * Where the export goes, from the save dialog, or null when it was cancelled
 * or a file there shouldn't be replaced. Never inside the vault.
 */
async function askOutput(context: Context, file: TFile, format: Format, vault: string): Promise<string | null> {
	const { name, extension } = FORMATS[format];
	const answer = await remote.dialog.showSaveDialog({
		defaultPath: join(expandHome(startFolder(context.settings, existsSync), homedir()), `${file.basename}.${extension}`),
		filters: [{ name, extensions: [extension] }],
		properties: ['showOverwriteConfirmation'],
	});
	if (answer.canceled || !answer.filePath) return null;
	const output = withExtension(answer.filePath, extension);
	// Nothing is written in the vault: a Markdown export saved next to its
	// source would be the note. Before asking about replacing a file, which
	// would be a question with no right answer.
	if (insideVault(vault, output, realpathSync)) {
		throw new ExportError(`${output} is inside your vault. Due Credit doesn't save exports there, so an export can never replace a note. Please save it somewhere outside the vault.`);
	}
	// The dialog asked about replacing the name as typed, not this one.
	if (output !== answer.filePath && existsSync(output) && !(await confirmReplace(context, output))) return null;
	return output;
}

function confirmReplace(context: Context, output: string): Promise<boolean> {
	return confirm(
		context.app,
		`Replace ${basename(output)}?`,
		(el) => el.createEl('p', { text: `There's already a file with that name in ${dirname(output)}, and the export would replace it.` }),
		'Replace',
	);
}

/** The citations about to be lost, each with the key it most likely became, and a way to export anyway. */
function confirmLost(context: Context, lost: Lost, count: number, keys: string[]): Promise<boolean> {
	const bib = context.settings.bibliography ? basename(context.settings.bibliography) : 'your bibliography';
	const one = (list: string[]) => list.length === 1;
	// Each key, and the key it most likely was, since Better BibTeX changing
	// one is the usual reason.
	const list = (el: HTMLElement, missing: string[]) => {
		const ul = el.createEl('ul');
		for (const key of missing) {
			const li = ul.createEl('li');
			li.createEl('code', { text: key });
			const near = nearKey(key, keys);
			if (near !== null) {
				li.appendText(' (did you mean ');
				li.createEl('code', { text: near });
				li.appendText('?)');
			}
		}
	};
	return confirm(
		context.app,
		count === 1 ? "A link isn't in the bibliography" : `${count} links aren't in the bibliography`,
		(el) => {
			if (lost.papers.length > 0) {
				el.createEl('p', {
					text: one(lost.papers)
						? `This links to a paper that ${bib} doesn't have, so it'll export as plain text instead of a citation:`
						: `These link to papers that ${bib} doesn't have, so they'll export as plain text instead of citations:`,
				});
				list(el, lost.papers);
				el.createEl('p', { text: "Usually Better BibTeX changed the key, or its auto-export hasn't run since you added the paper." });
			}
			if (lost.unresolved.length > 0) {
				el.createEl('p', {
					text: one(lost.unresolved)
						? `This doesn't link to a note, and ${bib} has no key by its name either. It'll export as plain text:`
						: `These don't link to a note, and ${bib} has no keys by their names either. They'll export as plain text:`,
				});
				list(el, lost.unresolved);
				el.createEl('p', {
					text: "A paper you cited by its key before Better BibTeX's auto-export added it ends up here. So does a link to a note you haven't written yet, when its name is one word.",
				});
			}
		},
		'Export anyway',
	);
}

/** Say where the file went, with a way to open it. Pandoc's warnings come along. */
function exported(output: string, warnings: string): void {
	const fragment = createFragment((el) => {
		el.createDiv({ text: `Exported ${basename(output)}` });
		const actions = el.createDiv();
		actions.createEl('a', { text: 'Open', href: '#' }).addEventListener('click', () => void shell.openPath(output));
		actions.appendText(' · ');
		actions.createEl('a', { text: 'Show in folder', href: '#' }).addEventListener('click', () => shell.showItemInFolder(output));
		if (warnings) el.createEl('pre', { text: warnings });
	});
	new Notice(fragment, warnings ? 0 : 10000);
}
