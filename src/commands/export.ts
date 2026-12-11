// Export a note: read it, make it pandoc's markdown, check its citations, and
// run pandoc. Every decision is the core's; this wires it to Obsidian.
import { existsSync, realpathSync } from 'fs';
import { readFile } from 'fs/promises';
import { homedir } from 'os';
import path, { basename, dirname, join } from 'path';
import { remote, shell } from 'electron';
import { FileSystemAdapter, MarkdownView, Notice, parseYaml, type TFile } from 'obsidian';
import {
	bibEntries,
	checkArgs,
	ExportError,
	findOnPath,
	insideVault,
	isFile,
	lineBreaks,
	lostCitations,
	nearKey,
	noteStyle,
	obsidianVault,
	pandocFor,
	prepare,
	runCheck,
	splitFrontmatter,
	withExtension,
	withFiles,
	type Lost,
} from 'obsidian-citation-core';
import { inputFiles } from '../core/arguments';
import { documentMetadata, FORMATS, MARKDOWN_TEMPLATE, pandocArgs, type Format } from '../core/formats';
import { exportInputs } from '../core/inputs';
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

	// Read once: the note's own style and template come from the same text
	// that's exported.
	const text = await current();
	const { yaml } = splitFrontmatter(text);
	// Every file the export needs is there, before anything slow happens.
	const inputs = exportInputs(format, settings, yaml === null ? null : properties(yaml), {
		vault,
		home,
		exists: existsSync,
		onPath: (name) => findOnPath(name, process.env, path, isFile, process.platform),
	});
	if ('problem' in inputs) throw new ExportError(inputs.problem);
	const { bibliography, csl, referenceDoc, extra, pdfEngine, bibliographies } = inputs;

	const pandoc = await pandocFor(settings.pandocPath, vault, SETTINGS);
	// Every export, for a pandoc that turns some citations into text.
	if (pandoc.notice) new Notice(pandoc.notice, 0);
	// No file of yours that pandoc would read in place of the note.
	const read = extra.length > 0 ? inputFiles(await pandoc.dumpArgs(extra)) : [];
	if (read.length > 0) {
		throw new ExportError(`Your Pandoc arguments include ${read.join(', ')}, which pandoc would export instead of the note. Make it an option's value, or leave it out.`);
	}

	const lookup = obsidianVault({ metadataCache: app.metadataCache, adapter }, file.path, properties);
	const notes = csl !== null && noteStyle(await readFile(csl, 'utf8'));
	const prepared = prepare(text, lookup, {
		keyProperty: settings.keyProperty,
		metadata: (frontmatter, title) => documentMetadata(frontmatter, title, file.basename, notes),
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

	// The keys, for the filter, read here: in Lua it would open the files by
	// their bytes, which on Windows can miss one under a user folder like Jörg's.
	const keys: string[] = [];
	for (const path of bibliographies) {
		try {
			keys.push(...bibEntries(await readFile(path, 'utf8')).map((entry) => entry.key));
		} catch {
			throw new ExportError(`Due Credit couldn't read the bibliography at ${path}. Check that the file is there and that you can open it.`);
		}
	}

	// One folder of pandoc's files for the check and the export.
	const own = { 'markdown.template': MARKDOWN_TEMPLATE };
	const done = await withFiles({ ...prepared, bibliographyKeys: bibliographies.length > 0 ? keys : undefined }, own, async (files) => {
		// The citations about to come out as plain text, as the filter itself
		// reports them. Asked whenever there's a bibliography, so an empty one
		// can't lose them all without a word; without any, every link is meant
		// as its words.
		const report = await runCheck(pandoc, checkArgs({ ...files, ...reading, output: files.checked }), prepared.markdown, files.checked);
		const lost = lostCitations(report, prepared.linkOf);
		const count = lost.papers.length + lost.unresolved.length;
		if (bibliographies.length > 0 && count > 0 && !(await confirmLost(context, lost, count, report.keys))) return null;

		const output = await askOutput(context, file, format, vault);
		if (output === null) return null;
		// A PDF takes seconds, and without this the command looks like it did nothing.
		const progress = new Notice(`Exporting ${basename(output)}…`, 0);
		try {
			const warnings = await pandoc.run(pandocArgs(format, { ...files, template: files['markdown.template'], ...reading, csl, referenceDoc, pdfEngine, output }), prepared.markdown);
			return { output, warnings };
		} finally {
			progress.hide();
		}
	});
	if (done === null) return;

	context.settings.lastFolder = dirname(done.output);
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
		defaultPath: join(startFolder(context.settings, existsSync, remote.app.getPath('documents')), `${file.basename}.${extension}`),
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
