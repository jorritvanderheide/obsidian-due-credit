import { Notice, Plugin, TFile } from 'obsidian';
import { ExportError } from 'obsidian-citation-core';
import { addPage, insertCitation, toggleAuthorAt } from './commands/cite';
import { exportNote } from './commands/export';
import { FORMATS, type Format } from './core/formats';
import { loadSettings, type Settings } from './core/settings';
import { CitationSuggest } from './ui/citation-suggest';
import { SettingsTab } from './ui/settings-tab';

export default class DueCredit extends Plugin {
	settings!: Settings;

	async onload() {
		this.settings = loadSettings(await this.loadData());
		const settingsTab = new SettingsTab(this.app, this);
		this.addSettingTab(settingsTab);
		// Obsidian builds the tab when it's added, before the vault is read, and
		// opening it doesn't build it again: its notes on the key property would
		// stay what they were before any note was there.
		this.app.workspace.onLayoutReady(() => {
			settingsTab.refresh();
			void settingsTab.findPrograms();
			void settingsTab.findStyles();
		});

		for (const format of Object.keys(FORMATS) as Format[]) {
			this.addCommand({
				id: `export-${format}`,
				name: `Export to ${FORMATS[format].name}`,
				checkCallback: (checking) => {
					const file = this.app.workspace.getActiveFile();
					if (file?.extension !== 'md') return false;
					if (!checking) this.attempt(exportNote(this, file, format));
					return true;
				},
			});
		}

		// Only where there's a note to write in.
		this.addCommand({ id: 'insert-citation', name: 'Insert citation', editorCallback: (editor, ctx) => this.attempt(insertCitation(this, editor, ctx.file?.path ?? '')) });
		this.addCommand({ id: 'add-page', name: 'Add page to citation', editorCallback: (editor) => this.attempt(addPage(this, editor)) });
		this.addCommand({ id: 'toggle-author', name: 'Toggle author in citation', editorCallback: (editor) => toggleAuthorAt(editor) });
		this.registerEditorSuggest(new CitationSuggest(this));

		this.registerEvent(
			this.app.workspace.on('file-menu', (menu, file) => {
				if (!(file instanceof TFile) || file.extension !== 'md') return;
				for (const format of Object.keys(FORMATS) as Format[]) {
					menu.addItem((item) =>
						item
							.setTitle(`Export to ${FORMATS[format].name}`)
							.setIcon('file-output')
							.setSection('action')
							.onClick(() => this.attempt(exportNote(this, file, format))),
					);
				}
			}),
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	/**
	 * Every failure becomes a notice. A rejection left unhandled is swallowed,
	 * and a command that failed looks like one that never started. A failure
	 * Due Credit wrote a sentence for says it; any other is a bug, said as
	 * one, with what it was at the end.
	 */
	private attempt(done: Promise<void>) {
		done.catch((error: unknown) => {
			const message = error instanceof Error ? error.message : String(error);
			if (error instanceof ExportError || message.includes('This is a bug.')) {
				new Notice(message, 0);
				return;
			}
			console.error(error);
			new Notice(`Due Credit ran into something it didn't expect. This is a bug. Please open an issue, and say what you were doing. (${message})`, 0);
		});
	}
}
