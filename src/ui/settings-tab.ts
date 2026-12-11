import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import { homedir } from 'os';
import path, { join } from 'path';
import { remote } from 'electron';
import { debounce, FileSystemAdapter, PluginSettingTab, type App, type SettingDefinitionItem } from 'obsidian';
import { bibEntries, findOnPath, installedStyles, isFile, keyPropertyStatus, pandocFor, settingPath, styleChoices, type Style, ANOTHER_STYLE } from 'obsidian-citation-core';
import { refused, splitArgs } from '../core/arguments';
import { bibliographyProblem, choosePdfEngine, isWebAddress, noteStylePath, webStyle } from '../core/inputs';
import { loadSettings, type Settings } from '../core/settings';
import type DueCredit from '../main';

/**
 * What the tab says about the world outside the plugin, under the setting it
 * concerns, each with the space before it, or empty when there's nothing to
 * say. Worked out together (`look`), so nothing in it is older than the rest.
 */
interface Status {
	pandoc: string;
	bibliography: string;
	keyProperty: string;
	styles: Style[];
	csl: string;
	referenceDoc: string;
}

const NOTHING: Status = { pandoc: '', bibliography: '', keyProperty: '', styles: [], csl: '', referenceDoc: '' };

export class SettingsTab extends PluginSettingTab {
	private status: Status = NOTHING;
	/** The latest `refresh`, so an earlier one that finishes later doesn't show what it found. */
	private looking = 0;

	constructor(
		app: App,
		private readonly plugin: DueCredit,
	) {
		super(app, plugin);
	}

	getControlValue(key: string): unknown {
		return this.plugin.settings[key as keyof Settings];
	}

	/** Write a value back through the loader, so what is stored is what it would read, and look again. */
	async setControlValue(key: string, picked: unknown): Promise<void> {
		let value = picked;
		// Another .csl file: the one you pick, or the style as it was when you cancel.
		if (key === 'csl' && value === ANOTHER_STYLE) {
			const file = await pickStyleFile();
			if (file === null) {
				this.update();
				return;
			}
			value = file;
		}
		this.plugin.settings = loadSettings({ ...this.plugin.settings, [key]: value });
		await this.plugin.saveSettings();
		this.update();
		this.refreshSoon();
	}

	/**
	 * Look at everything the tab says something about, pandoc, the PDF engine,
	 * the files the settings name, Zotero's styles and the notes' key property,
	 * and show it. When Obsidian has read the vault, after a setting changes,
	 * and when the tab closes, so it's as things are the next time it opens:
	 * opening it builds nothing. It runs pandoc, so not on every rebuild.
	 */
	async refresh(): Promise<void> {
		const run = ++this.looking;
		const status = await this.look();
		if (run !== this.looking) return;
		this.status = status;
		this.update();
	}

	/** `refresh`, once typing in a setting has stopped for a moment. */
	private readonly refreshSoon = debounce(() => void this.refresh(), 500, true);

	hide(): void {
		super.hide();
		void this.refresh();
	}

	private async look(): Promise<Status> {
		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return NOTHING;
		const settings = this.plugin.settings;
		const vault = adapter.getBasePath();
		const home = homedir();
		const [pandoc, bibliography, styles] = await Promise.all([this.programs(settings, vault, home), this.bibliography(settings, vault, home), installedStyles(home)]);
		return {
			pandoc,
			bibliography,
			styles,
			keyProperty: this.keyProperty(settings.keyProperty),
			csl: this.csl(settings.csl, vault, home, styles),
			referenceDoc: settings.referenceDoc === '' || existsSync(settingPath(settings.referenceDoc, vault, home)) ? '' : ` ⚠ There's no file at ${settingPath(settings.referenceDoc, vault, home)}, so Word exports stop until you fix or clear this.`,
		};
	}

	/** Pandoc and its version, and the PDF engine, or what's wrong: the setting a stranger most often gets wrong. */
	private async programs(settings: Settings, vault: string, home: string): Promise<string> {
		let found: string;
		try {
			const pandoc = await pandocFor(settings.pandocPath, vault, 'Settings → Due Credit');
			found = ` Found pandoc${pandoc.version ? ` ${pandoc.version}` : ''} at ${pandoc.executable}.${pandoc.notice ? ` ⚠ ${pandoc.notice}` : ''}`;
		} catch (error) {
			found = ` ⚠ ${error instanceof Error ? error.message : String(error)}`;
		}
		const engine = choosePdfEngine(splitArgs(settings.extraArgs, home), (name) => findOnPath(name, process.env, path, isFile, process.platform));
		if (engine.kind === 'found') found += ` A PDF goes through ${engine.engine}.`;
		if (engine.kind === 'none') found += ' ⚠ A PDF needs xelatex, which comes with a TeX distribution, or typst, and neither was found. Word and Markdown work without them.';
		return found;
	}

	/** What's wrong with the bibliography, or how many works it holds, so you know it's the right one. */
	private async bibliography(settings: Settings, vault: string, home: string): Promise<string> {
		if (settings.bibliography === '') return '';
		const file = settingPath(settings.bibliography, vault, home);
		const problem = bibliographyProblem(file, existsSync);
		if (problem !== null) return ` ⚠ ${problem}`;
		try {
			const works = bibEntries(await readFile(file, 'utf8')).length;
			return works === 0 ? ` ⚠ There's nothing to cite in ${file} yet.` : ` Found ${works} ${works === 1 ? 'work' : 'works'} in it.`;
		} catch {
			return ` ⚠ Due Credit couldn't read ${file}. Check that you can open it.`;
		}
	}

	// Said without a warning sign: naming paper notes for their keys works
	// without the property, and someone who does is not doing it wrong.
	private keyProperty(property: string): string {
		if (property === '') return '';
		const status = keyPropertyStatus(this.app.vault.getMarkdownFiles().map((file) => this.app.metadataCache.getFileCache(file)?.frontmatter), property);
		return status === null ? '' : ` ${status}`;
	}

	private csl(value: string, vault: string, home: string, styles: Style[]): string {
		// Said plainly: pandoc's own style is a fine answer, and needs no styles.
		const none = styles.length === 0 ? ` Zotero's styles folder, ${join(home, 'Zotero', 'styles')}, has no styles. Install a style in Zotero, or choose Another .csl file… to pick one.` : '';
		if (value === '') return none;
		if (isWebAddress(value)) return ` ⚠ ${webStyle(false)}`;
		const file = noteStylePath(value, vault, home);
		return existsSync(file) ? '' : ` ⚠ There's no citation style at ${file}.`;
	}

	/** Worked out from the setting alone, so always as it is. */
	private argsStatus(): string {
		const refusal = refused(splitArgs(this.plugin.settings.extraArgs, homedir()));
		return refusal ? ` ⚠ Due Credit can't pass ${refusal.arg} on to pandoc, because ${refusal.why}. Exports stop until you take it out.` : '';
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: 'group',
				heading: 'Pandoc',
				items: [
					{
						name: 'Pandoc',
						desc: "Due Credit runs the pandoc you installed, from pandoc.org/installing. If you installed it, this can usually stay pandoc. If Due Credit doesn't find it, give its full path, which also works for pandoc's zip file on a computer where you can't install programs. A PDF also needs xelatex, which comes with any TeX distribution, or typst." + this.status.pandoc,
						control: { type: 'text', key: 'pandocPath', placeholder: 'pandoc' },
					},
				],
			},
			{
				type: 'group',
				heading: 'Citations',
				items: [
					{
						name: 'Bibliography',
						desc:
							'The .bib file that Better BibTeX’s auto-export keeps up to date. A link to one of its keys, like [[marsh2024]], exports as a citation, and any other link as its text. The file can be in your vault, or outside it with a full path, like C:\\Users\\you\\Zotero\\library.bib, or one starting with ~. Leave it empty to export without citations.' +
							this.status.bibliography,
						control: { type: 'text', key: 'bibliography', placeholder: 'Literature/library.bib' },
					},
					{
						name: 'Citation style',
						desc: 'The styles Zotero has installed, by the names Zotero shows. To add one, install it in Zotero under Settings → Cite. For a .csl file Zotero doesn’t have, choose Another .csl file… and pick it. A note with a csl property uses that style instead, and it can also name a .csl file.' + this.status.csl,
						control: { type: 'dropdown', key: 'csl', options: styleChoices(this.status.styles, this.plugin.settings.csl) },
					},
					{
						name: 'Cite with @',
						desc: 'Type @ in a note, and a list of your papers opens to cite one from. Turn it off if you write @ for other things, like handles. Insert citation works either way.',
						control: { type: 'toggle', key: 'citeOnAt' },
					},
					{
						name: 'Show citations as they read',
						desc: 'In Live Preview and Reading view, a link to a paper shows as its citation, like (Jacobs, 2024), the way an export writes it in your citation style. Your Pandoc arguments aren’t used for this. Under a footnote style it shows the footnote’s number, and hovering shows the footnote. Your note keeps the link. Put the cursor on a citation to see the link and change it. It uses pandoc, so a citation you change shows its new words a moment after you stop typing.',
						control: { type: 'toggle', key: 'showCitations' },
					},
					{
						name: 'Citation key property',
						desc: 'The property that holds a paper note’s citation key. A link to a note with one cites that key, whatever the note is called. When Better BibTeX changes a key, your links keep working once the property has the new one, and until then the check before an export lists the link. A paper note without the property isn’t checked. Paper Trail writes citekey.' + this.status.keyProperty,
						control: { type: 'text', key: 'keyProperty', placeholder: 'citekey' },
					},
				],
			},
			{
				type: 'group',
				heading: 'Exports',
				items: [
					{
						name: 'Word template',
						desc:
							'A Word file with the fonts, headings and margins your university or journal wants, for Word exports to use. It can be in your vault, or outside it with a full path, like C:\\Users\\you\\Templates\\thesis.docx, or one starting with ~. Leave it empty for pandoc’s default styles. To make one from those, run pandoc -o reference.docx --print-default-data-file reference.docx and change the styles in Word. A note with a reference-doc property uses that template instead.' +
							this.status.referenceDoc,
						control: { type: 'text', key: 'referenceDoc', placeholder: 'Pandoc’s own' },
					},
					{
						name: 'Pandoc arguments',
						desc:
							'Added to every export, like --toc, --number-sections, -V geometry:margin=2.5cm or --filter pandoc-crossref. A filter of yours runs after Due Credit’s own and before the citations are formatted. Put quotes around a value with spaces. ~ is your home folder, and a relative path starts from your vault. Due Credit can’t pass on an argument that changes where the file goes, how the note is read or the format, and if you add one, it says so here.' +
							this.argsStatus(),
						control: { type: 'text', key: 'extraArgs', placeholder: '--toc --number-sections' },
					},
				],
			},
		];
	}
}

/** Whether the file dialog is open: picking from the list again then opens no second one. */
let picking = false;

/** A `.csl` file you pick in the system's file dialog, or null when you cancel, or while it's open already. */
async function pickStyleFile(): Promise<string | null> {
	if (picking) return null;
	picking = true;
	try {
		return await openStyleFile();
	} finally {
		picking = false;
	}
}

async function openStyleFile(): Promise<string | null> {
	const answer = await remote.dialog.showOpenDialog({ title: 'Choose a citation style', properties: ['openFile'], filters: [{ name: 'Citation style', extensions: ['csl'] }] });
	return answer.canceled ? null : (answer.filePaths[0] ?? null);
}
