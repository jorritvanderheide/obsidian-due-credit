// Export a note: read it, make it pandoc's markdown, and run pandoc.
import { existsSync, readFileSync, realpathSync, statSync } from 'fs';
import { readFile } from 'fs/promises';
import { homedir } from 'os';
import path, { basename, dirname, isAbsolute, join } from 'path';
import { remote, shell } from 'electron';
import { FileSystemAdapter, MarkdownView, Notice, parseYaml, requestUrl, type App, type TFile } from 'obsidian';
import {
	bibliographiesIn,
	bibliographyKind,
	bibliographyPaths,
	BUILT_IN,
	builtInFolder,
	choosePandoc,
	choosePdfEngine,
	missingBibliography,
	missingNoteFile,
	missingStyle,
	nearKey,
	expandHome,
	ExportError,
	findOnPath,
	FORMATS,
	inputFiles,
	insideVault,
	lineBreaks,
	noteOverrides,
	noteStyle,
	noteStylePath,
	pandocArgs,
	pandocFor,
	prepare,
	referenceKeys,
	refused,
	seen,
	seenArgs,
	settingPath,
	splitArgs,
	splitFrontmatter,
	styled,
	stylePath,
	withExtension,
	withFiles,
	type Format,
	type Missing,
	type Pandoc,
	type Vault,
} from 'obsidian-citation-core';
import { startFolder, type LastExport } from '../core/settings';
import { confirm } from '../ui/confirm';
import type { Context } from '../context';

/** Where pandoc's path is set, for the core's message when pandoc isn't there. */
const SETTINGS = 'Settings → Due Credit';

/**
 * Export the note. With `again`, its last export, into the same file without
 * the save dialog, after asking only when someone changed that file since.
 */
export async function exportNote(context: Context, file: TFile, format: Format, again?: LastExport): Promise<void> {
	const { app, settings } = context;
	const adapter = app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter)) throw new ExportError('Exporting needs the desktop app.');
	const vault = adapter.getBasePath();
	const home = homedir();

	const settingBibliographies = bibliographyPaths(settings.bibliography, vault, home);
	const absent = settingBibliographies.find((path) => !existsSync(path));
	if (absent !== undefined) throw new ExportError(missingBibliography(absent, 'export'));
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
	if (styled(format) && own.csl !== null) {
		csl = noteStylePath(own.csl, vault, home);
		if (!existsSync(csl)) throw new ExportError(missingNoteFile('csl', csl, 'Citation style'));
	} else if (styled(format) && settings.csl) {
		csl = stylePath(settings.csl, home);
		if (!existsSync(csl)) throw new ExportError(missingStyle(csl));
	}

	// Arguments of your own, except what Due Credit decides, and no file of
	// yours that pandoc would read in place of the note.
	const extra = splitArgs(settings.extraArgs, home);
	const refusal = refused(extra);
	if (refusal) {
		throw new ExportError(
			`Your Pandoc arguments include ${refusal.arg}, which Due Credit can't pass on to pandoc, because ${refusal.why}. Take it out of Pandoc arguments in Settings → Due Credit.`,
		);
	}
	// The built-in pandoc runs no PDF engine: said before it is downloaded for nothing.
	if (format === 'pdf' && choosePandoc(settings.pandocPath, (name) => findOnPath(name, process.env, path, existsSync)).kind === 'built-in') {
		throw new ExportError("A PDF needs pandoc and xelatex installed, and Due Credit can't find pandoc. Install both, or set pandoc's full path in Settings → Due Credit. Word, Markdown and LaTeX work without them.");
	}
	// xelatex, or typst on a computer without TeX, unless your arguments name an engine.
	let pdfEngine: 'xelatex' | 'typst' | undefined;
	if (format === 'pdf') {
		const choice = choosePdfEngine(extra, (name) => findOnPath(name, process.env, path, existsSync));
		if (choice.kind === 'none') {
			throw new ExportError("A PDF needs xelatex, which comes with a TeX distribution, or typst, and Due Credit can't find either. Install one, and restart Obsidian so it sees it. Word, Markdown and LaTeX work without them.");
		}
		if (choice.kind === 'found') pdfEngine = choice.engine;
	}
	const pandoc = await pandocToRun(app, settings.pandocPath, vault);
	if (pandoc === null) return;
	// Once a session, for a pandoc that turns some citations into text.
	if (pandoc.notice) new Notice(pandoc.notice, 0);
	// Your arguments' paths as pandoc sees them: a file outside the vault is
	// given to the built-in pandoc under a name of its own.
	const args = seenArgs(extra, (host) => pandoc.see(host), (value) => isAbsolute(value) && existsSync(value));
	const inputs = args.length > 0 ? inputFiles(await pandoc.dumpArgs(args)) : [];
	if (inputs.length > 0) {
		throw new ExportError(`Your Pandoc arguments include ${inputs.join(', ')}, which pandoc would export instead of the note. Make it an option's value, or leave it out.`);
	}

	const text = await current();
	const lookup: Vault = {
		resolve: (linkpath) => {
			const dest = app.metadataCache.getFirstLinkpathDest(linkpath, file.path);
			if (!dest) return null;
			return { path: dest.path, file: pandoc.see(adapter.getFullPath(dest.path)), frontmatter: app.metadataCache.getFileCache(dest)?.frontmatter };
		},
		// An embedded note, from disk, and never the note itself: Obsidian
		// shows nothing for a note that embeds itself.
		read: (path) => {
			if (path === file.path) return null;
			try {
				return readFileSync(adapter.getFullPath(path), 'utf8');
			} catch {
				return null;
			}
		},
		parseYaml: properties,
	};
	// Every bibliography pandoc reads, the setting's and any in your arguments, so
	// the check knows every key the export can cite. With the setting's given as
	// --bibliography, pandoc ignores one given as metadata.
	const bibliographies = [...settingBibliographies, ...bibliographiesIn(extra, settingBibliographies.length > 0).map((value) => settingPath(value, vault, home))].filter((path) => existsSync(path));
	// The filter reads keys from .bib and CSL JSON files, so the check reads them
	// the same way: a key only in a file of another kind is one that won't cite.
	const keys = bibliographies.length > 0 ? new Set((await Promise.all(bibliographies.map(async (path) => [...referenceKeys(path, await readFile(path, 'utf8'))]))).flat()) : null;
	const { markdown, metadata, missing } = prepare(text, lookup, {
		name: file.basename,
		papersFolder: settings.literatureFolder,
		keyProperty: settings.keyProperty,
		keys,
		noteStyle: csl !== null && noteStyle(await readFile(csl, 'utf8')),
	});
	const lost = missing.papers.length + missing.unresolved.length;
	if (keys !== null && lost > 0 && !(await confirmMissing(context, missing, lost, bibliographies.map((path) => basename(path)), keys))) return;

	const { name, extension } = FORMATS[format];
	let output: string;
	let picked: string;
	if (again) {
		output = picked = again.output;
	} else {
		const answer = await remote.dialog.showSaveDialog({
			defaultPath: join(expandHome(startFolder(settings, existsSync), home), `${file.basename}.${extension}`),
			filters: [{ name, extensions: [extension] }],
			properties: ['showOverwriteConfirmation'],
		});
		if (answer.canceled || !answer.filePath) return;
		picked = answer.filePath;
		output = withExtension(picked, extension);
	}
	// Nothing is written in the vault: a Markdown export saved next to its
	// source would be the note, and the dialog only asks whether to replace a
	// file. Before asking about replacing one, which would be a question with
	// no right answer.
	if (insideVault(vault, output, realpathSync)) {
		throw new ExportError(`${output} is inside your vault. Due Credit doesn't save exports there, so an export can never replace a note. Please save it somewhere outside the vault.`);
	}
	// The dialog asked about replacing the name as typed, not this one.
	if (output !== picked && existsSync(output) && !(await confirmReplace(context, output))) return;
	// Exporting again replaces the file without a dialog, so not when someone
	// changed it since, like comments a supervisor added in Word.
	if (again && changedSince(output, again.modified) && !(await confirmChanged(context, output))) return;

	let appConfig: unknown = null;
	try {
		appConfig = JSON.parse(await adapter.read(`${app.vault.configDir}/app.json`));
	} catch {
		// No app.json, or one that does not parse: Obsidian's defaults.
	}

	// A PDF takes seconds, and without this the command looks like it did nothing.
	const progress = new Notice(`Exporting ${basename(output)}…`, 0);
	let warnings: string;
	try {
		warnings = await withFiles(metadata, (files) =>
			pandoc.run(
				pandocArgs(
					format,
					seen(
						{
							...files,
							bibliographies: settingBibliographies,
							csl,
							resourcePath: [vault, dirname(adapter.getFullPath(file.path))].map((dir) => pandoc.see(dir)).join(pandoc.delimiter),
							hardLineBreaks: lineBreaks(appConfig),
							referenceDoc,
							extra: args,
							pdfEngine,
							output,
						},
						(host) => pandoc.see(host),
					),
				),
				markdown,
			),
		);
	} finally {
		progress.hide();
	}

	settings.lastFolder = dirname(output);
	settings.exports[file.path] = { output, format, modified: statSync(output).mtimeMs };
	await context.saveSettings();
	exported(output, warnings);
}

/** Whether the file is there and was written after `modified`, by someone other than the export. */
function changedSince(output: string, modified: number): boolean {
	try {
		return statSync(output).mtimeMs !== modified;
	} catch {
		return false;
	}
}

function confirmChanged(context: Context, output: string): Promise<boolean> {
	return confirm(
		context.app,
		`Replace ${basename(output)}?`,
		(el) => el.createEl('p', { text: `${basename(output)} in ${dirname(output)} changed since your last export, and exporting again would replace it. If someone added comments or changes there, keep a copy first.` }),
		'Replace',
	);
}

/**
 * The pandoc the **Pandoc** setting asks for. Without an installed one, the
 * built-in one, which is asked about and downloaded the first time; null when
 * that's declined.
 */
async function pandocToRun(app: App, setting: string, vault: string): Promise<Pandoc | null> {
	let downloading: Notice | null = null;
	try {
		return await pandocFor(
			setting,
			vault,
			SETTINGS,
			async () => {
				const yes = await confirm(
					app,
					'Download pandoc?',
					(el) => {
						el.createEl('p', { text: "Due Credit uses pandoc to turn a note into a document, and it can't find pandoc on this computer." });
						el.createEl('p', {
							text: `It can download pandoc ${BUILT_IN.version} for you, from pandoc's release on GitHub. It's a ${BUILT_IN.megabytes} MB download, kept in ${builtInFolder()}, outside your vault. This copy runs inside Obsidian, and makes Word, Markdown and LaTeX files.`,
						});
						el.createEl('p', {
							text: "You can also cancel and install pandoc yourself. If it's installed already, set its full path in the Due Credit settings, and export again.",
						});
					},
					'Download',
				);
				if (yes) downloading = new Notice(`Downloading pandoc ${BUILT_IN.version}…`, 0);
				return yes;
			},
			async (url) => (await requestUrl({ url })).arrayBuffer,
		);
	} catch (error) {
		if (error instanceof ExportError) throw error;
		throw new ExportError(`Couldn't download pandoc: ${error instanceof Error ? error.message : String(error)}. Try again, or install pandoc.`);
	} finally {
		(downloading as Notice | null)?.hide();
	}
}

function confirmReplace(context: Context, output: string): Promise<boolean> {
	return confirm(
		context.app,
		`Replace ${basename(output)}?`,
		(el) => el.createEl('p', { text: `There's already a file with that name in ${dirname(output)}, and the export would replace it.` }),
		'Replace',
	);
}

function confirmMissing(context: Context, missing: Missing, count: number, files: string[], known: Set<string>): Promise<boolean> {
	const bib = files.join(' or ');
	const unread = files.filter((file) => bibliographyKind(file) === null);
	const one = (keys: string[]) => keys.length === 1;
	// Each key, and the key it most likely was, since Better BibTeX changing
	// one is the usual reason.
	const list = (el: HTMLElement, keys: string[]) => {
		const ul = el.createEl('ul');
		for (const key of keys) {
			const li = ul.createEl('li');
			li.createEl('code', { text: key });
			const near = nearKey(key, known);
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
			if (unread.length > 0) {
				el.createEl('p', {
					text: `Due Credit can't read keys from ${unread.join(' or ')}, because it isn't a .bib or CSL JSON file, so a paper only in there isn't found. Export it from Zotero as Better BibTeX or CSL JSON.`,
				});
			}
			if (missing.papers.length > 0) {
				el.createEl('p', {
					text: one(missing.papers)
						? `This links to a paper that ${bib} doesn't have, so it'll export as plain text instead of a citation:`
						: `These link to papers that ${bib} doesn't have, so they'll export as plain text instead of citations:`,
				});
				list(el, missing.papers);
				el.createEl('p', {
					text: `Usually Better BibTeX changed the key, or its auto-export hasn't run since you added the paper. A paper note without a ${context.settings.keyProperty} property is looked up by its name, so it only cites when it's named for its key.`,
				});
			}
			if (missing.unresolved.length > 0) {
				el.createEl('p', {
					text: one(missing.unresolved)
						? `This doesn't link to a note, and ${bib} has no key by its name either. It'll export as plain text:`
						: `These don't link to a note, and ${bib} has no keys by their names either. They'll export as plain text:`,
				});
				list(el, missing.unresolved);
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
