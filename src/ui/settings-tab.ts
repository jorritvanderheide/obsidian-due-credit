import { existsSync } from 'fs';
import { homedir } from 'os';
import path, { join } from 'path';
import { FileSystemAdapter, PluginSettingTab, type App, type SettingDefinitionItem } from 'obsidian';
import { findOnPath, installedStyles, isFile, keyPropertyStatus, pandocFor, settingPath, type Style } from 'obsidian-citation-core';
import { refused, splitArgs } from '../core/arguments';
import { bibliographyProblem, choosePdfEngine, isWebAddress, noteStylePath, webStyle } from '../core/inputs';
import { loadSettings, styleChoices, type Settings } from '../core/settings';
import type DueCredit from '../main';

export class SettingsTab extends PluginSettingTab {
	/** What was found for the Pandoc setting: pandoc, its version, and the PDF engine, or what's wrong. */
	private programs = '';

	constructor(
		app: App,
		private readonly plugin: DueCredit,
	) {
		super(app, plugin);
	}

	getControlValue(key: string): unknown {
		return this.plugin.settings[key as keyof Settings];
	}

	/** Write a value back through the loader, so what is stored is what it would read. */
	async setControlValue(key: string, value: unknown): Promise<void> {
		this.plugin.settings = loadSettings({ ...this.plugin.settings, [key]: value });
		await this.plugin.saveSettings();
		this.update();
		if (key === 'pandocPath' || key === 'extraArgs') void this.findPrograms();
	}

	/**
	 * Look for pandoc and a PDF engine, and say what was found under the Pandoc
	 * setting, the one a stranger most often gets wrong. When Obsidian has
	 * started, and after a change to Pandoc or Pandoc arguments: it runs a
	 * program, so not on every rebuild of the tab.
	 */
	async findPrograms(): Promise<void> {
		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return;
		let found: string;
		try {
			const pandoc = await pandocFor(this.plugin.settings.pandocPath, adapter.getBasePath(), 'Settings → Due Credit');
			found = ` Found pandoc${pandoc.version ? ` ${pandoc.version}` : ''} at ${pandoc.executable}.${pandoc.notice ? ` ⚠ ${pandoc.notice}` : ''}`;
		} catch (error) {
			found = ` ⚠ ${error instanceof Error ? error.message : String(error)}`;
		}
		const engine = choosePdfEngine(splitArgs(this.plugin.settings.extraArgs, homedir()), (name) => findOnPath(name, process.env, path, isFile, process.platform));
		if (engine.kind === 'found') found += ` A PDF goes through ${engine.engine}.`;
		if (engine.kind === 'none') found += ' ⚠ A PDF needs xelatex, which comes with a TeX distribution, or typst, and neither was found. Word and Markdown work without them.';
		if (found === this.programs) return;
		this.programs = found;
		this.update();
	}

	/** A setting that must agree with something outside the plugin says when it does not. */
	private fileStatus(value: string, stops: string): string {
		const adapter = this.app.vault.adapter;
		if (value === '' || !(adapter instanceof FileSystemAdapter)) return '';
		const path = settingPath(value, adapter.getBasePath(), homedir());
		return existsSync(path) ? '' : ` ⚠ There's no file at ${path}, so ${stops} until you fix or clear this.`;
	}

	private bibliographyStatus(): string {
		const adapter = this.app.vault.adapter;
		const value = this.plugin.settings.bibliography;
		if (value === '' || !(adapter instanceof FileSystemAdapter)) return '';
		const problem = bibliographyProblem(settingPath(value, adapter.getBasePath(), homedir()), existsSync);
		return problem === null ? '' : ` ⚠ ${problem}`;
	}

	private argsStatus(): string {
		const refusal = refused(splitArgs(this.plugin.settings.extraArgs, homedir()));
		return refusal ? ` ⚠ Due Credit can't pass ${refusal.arg} on to pandoc, because ${refusal.why}. Exports stop until you take it out.` : '';
	}

	private cslStatus(): string {
		const adapter = this.app.vault.adapter;
		const value = this.plugin.settings.csl;
		if (value === '' || !(adapter instanceof FileSystemAdapter)) return '';
		if (isWebAddress(value)) return ` ⚠ ${webStyle(false)}`;
		const path = noteStylePath(value, adapter.getBasePath(), homedir());
		return existsSync(path) ? '' : ` ⚠ There's no citation style at ${path}.`;
	}

	/** The key property's status, as last worked out, for the property it was worked out for. */
	private keyRead: { property: string; status: string } | null = null;

	// Said without a warning sign: naming paper notes for their keys works
	// without the property, and someone who does is not doing it wrong. Worked
	// out again for another property, or when Obsidian has read the vault
	// (`refresh`), not on every change in the tab: it reads every note.
	private keyStatus(): string {
		const property = this.plugin.settings.keyProperty;
		if (property === '') return '';
		if (this.keyRead?.property !== property) {
			const status = keyPropertyStatus(this.app.vault.getMarkdownFiles().map((file) => this.app.metadataCache.getFileCache(file)?.frontmatter), property);
			this.keyRead = { property, status: status === null ? '' : ` ${status}` };
		}
		return this.keyRead.status;
	}

	/** Show the tab as the vault is now: once Obsidian has read it, and before, its notes weren't there. */
	refresh(): void {
		this.keyRead = null;
		this.update();
	}

	/** The styles Zotero has installed, for Citation style, as last read. */
	private styles: Style[] = [];

	/**
	 * Read the styles Zotero has installed: when Obsidian has started, and
	 * when the tab closes, so one installed in Zotero since is there the next
	 * time it opens. Opening it builds nothing, so that can't be the moment.
	 */
	async findStyles(): Promise<void> {
		const styles = await installedStyles(homedir());
		if (JSON.stringify(styles) === JSON.stringify(this.styles)) return;
		this.styles = styles;
		this.update();
	}

	hide(): void {
		super.hide();
		void this.findStyles();
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: 'group',
				heading: 'Pandoc',
				items: [
					{
						name: 'Pandoc',
						desc: "Due Credit runs the pandoc you installed, from pandoc.org/installing. If you installed it, this can usually stay pandoc. If Due Credit doesn't find it, give its full path, which also works for pandoc's zip file on a computer where you can't install programs. A PDF also needs xelatex, which comes with any TeX distribution, or typst." + this.programs,
						control: { type: 'text', key: 'pandocPath', placeholder: 'pandoc' },
					},
					{
						name: 'Pandoc arguments',
						desc:
							'Added to every export, like --toc, --number-sections, -V geometry:margin=2.5cm or --filter pandoc-crossref. A filter of yours runs after Due Credit’s own and before the citations are formatted. Put quotes around a value with spaces. ~ is your home folder, and a relative path starts from your vault. Due Credit can’t pass on an argument that changes where the file goes, how the note is read or the format, and if you add one, it says so here.' +
							this.argsStatus(),
						control: { type: 'text', key: 'extraArgs', placeholder: '--toc --number-sections' },
					},
					{
						name: 'Word template',
						desc:
							'A Word file with the fonts, headings and margins your university or journal wants, for Word exports to use. It can be in your vault, or outside it with a full path, like C:\\Users\\you\\Templates\\thesis.docx, or one starting with ~. Leave it empty for pandoc’s default styles. To make one from those, run pandoc -o reference.docx --print-default-data-file reference.docx and change the styles in Word. A note with a reference-doc property uses that template instead.' +
							this.fileStatus(this.plugin.settings.referenceDoc, 'Word exports stop'),
						control: { type: 'text', key: 'referenceDoc', placeholder: 'Pandoc’s own' },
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
							this.bibliographyStatus(),
						control: { type: 'text', key: 'bibliography', placeholder: 'Literature/library.bib' },
					},
					{
						name: 'Citation key property',
						desc: 'The property that holds a paper note’s citation key. A link to a note with one cites that key, whatever the note is called. When Better BibTeX changes a key, your links keep working once the property has the new one, and until then the check before an export lists the link. A paper note without the property isn’t checked. Paper Trail writes citekey.' + this.keyStatus(),
						control: { type: 'text', key: 'keyProperty', placeholder: 'citekey' },
					},
					{
						name: 'Citation style',
						desc: `The styles Zotero has installed, by the names Zotero shows. To add one, install it in Zotero under Settings → Cite. A note with a csl property uses that style instead, and it can also name a .csl file.${this.styles.length === 0 ? ` ⚠ There are no styles in ${join(homedir(), 'Zotero', 'styles')}. Install one in Zotero, or give a note a csl property.` : ''}` + this.cslStatus(),
						control: { type: 'dropdown', key: 'csl', options: styleChoices(this.styles, this.plugin.settings.csl) },
					},
					{
						name: 'Cite with @',
						desc: 'Type @ in a note, and a list of your papers opens to cite one from. Turn it off if you write @ for other things, like handles. Insert citation works either way.',
						control: { type: 'toggle', key: 'citeOnAt' },
					},
				],
			},
		];
	}
}
