// Export a note: read it, make it pandoc's markdown, check its citations, and
// run pandoc. Every decision is the core's; this wires it to Obsidian.
import { existsSync, realpathSync } from 'fs';
import { readFile } from 'fs/promises';
import { homedir } from 'os';
import path, { basename, dirname, join } from 'path';
import { remote, shell } from 'electron';
import { FileSystemAdapter, Notice, parseYaml, type TFile } from 'obsidian';
import {
	bibliographyKeys,
	checkArgs,
	ExportError,
	findOnPath,
	hardLineBreaks,
	insideVault,
	isFile,
	lostCitations,
	lostDialog,
	noteStyle,
	noteText,
	obsidianVault,
	pandocFor,
	prepare,
	resourcePath,
	runCheck,
	splitFrontmatter,
	withExtension,
	withFiles,
	type LostDialog,
	type Said,
} from 'obsidian-citation-core';
import { inputFiles } from '../core/arguments';
import { documentMetadata, FORMATS, MARKDOWN_TEMPLATE, pandocArgs, type Format } from '../core/formats';
import { exportInputs, lostBibliography, type Where } from '../core/inputs';
import { SETTINGS, startFolder } from '../core/settings';
import { confirm } from '../ui/confirm';
import type { Context } from '../context';

/** Where an export looks on this computer, for the vault at `vault`. */
export function whereFor(vault: string): Where {
	return { vault, home: homedir(), exists: existsSync, onPath: (name) => findOnPath(name, process.env, path, isFile, process.platform) };
}

export async function exportNote(context: Context, file: TFile, format: Format): Promise<void> {
	const { app, settings } = context;
	const adapter = app.vault.adapter;
	if (!(adapter instanceof FileSystemAdapter)) throw new ExportError('Exporting needs the desktop app.');
	const vault = adapter.getBasePath();

	// Not exported without them: the author and date would go missing without a word.
	const properties = (yaml: string): unknown => {
		try {
			return parseYaml(yaml) as unknown;
		} catch {
			throw new ExportError(`The properties of ${file.basename} have a mistake in them, so Due Credit can't export it. Open the note in source mode, where Obsidian shows what's wrong.`);
		}
	};

	// Read once, from an editor the note is open in, since the file can be a
	// couple of seconds behind what you just typed: the note's own style and
	// template come from the same text that's exported.
	const text = await noteText(app, file);
	const { yaml } = splitFrontmatter(text);
	// Every file the export needs is there, before anything slow happens.
	const inputs = exportInputs(format, settings, yaml === null ? null : properties(yaml), whereFor(vault));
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
	const notes = csl !== null && noteStyle(await styleText(csl));
	const prepared = prepare(text, lookup, {
		keyProperty: settings.keyProperty,
		metadata: (frontmatter, title) => documentMetadata(frontmatter, title, file.basename, notes),
	});

	const reading = { bibliography, resourcePath: resourcePath(adapter, file), hardLineBreaks: await hardLineBreaks(app), extra };
	const keys = await bibliographyKeys(bibliographies, 'Due Credit');

	// One folder of pandoc's files for the check and the export.
	const own = { 'markdown.template': MARKDOWN_TEMPLATE };
	const done = await withFiles({ ...prepared, bibliographyKeys: keys }, own, async (files) => {
		// The citations about to come out as plain text, as the filter itself
		// reports them.
		const report = await runCheck(pandoc, checkArgs({ ...files, ...reading, output: files.checked }), prepared.markdown, files.checked);
		const dialog = lostDialog(lostCitations(report, prepared.linkOf), report.keys, lostBibliography(inputs), { verb: 'Export', shows: 'export' });
		if (dialog !== null && !(await confirmLost(context, dialog))) return null;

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
function confirmLost(context: Context, dialog: LostDialog): Promise<boolean> {
	const said = (el: HTMLElement, parts: Said[]) => {
		for (const part of parts) {
			if (typeof part === 'string') el.appendText(part);
			else el.createEl('code', { text: part.code });
		}
	};
	return confirm(
		context.app,
		dialog.title,
		(el) => {
			for (const section of dialog.sections) {
				el.createEl('p', { text: section.says });
				const ul = el.createEl('ul');
				for (const item of section.items) said(ul.createEl('li'), item);
				el.createEl('p', { text: section.why });
			}
		},
		dialog.button,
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

/** The citation style's file. It is there, `exportInputs` checked, so a failure here is one you can fix. */
async function styleText(csl: string): Promise<string> {
	try {
		return await readFile(csl, 'utf8');
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error);
		throw new ExportError(`Due Credit couldn't read the citation style. Check that you can open the file, or choose another style in the note's csl property or in ${SETTINGS} → Citation style. (${csl}: ${why})`);
	}
}
