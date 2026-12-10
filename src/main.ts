import { Notice, Plugin, TFile } from 'obsidian';
import { ExportError, FORMATS, type Format } from 'obsidian-citation-core';
import { addPage, insertCitation, toggleAuthorAt } from './commands/cite';
import { exportNote } from './commands/export';
import { deletedExports, loadSettings, movedExports, type Settings } from './core/settings';
import { CitationSuggest } from './ui/citation-suggest';
import { SettingsTab } from './ui/settings-tab';

export default class DueCredit extends Plugin {
	settings!: Settings;

	async onload() {
		this.settings = loadSettings(await this.loadData());
		const settingsTab = new SettingsTab(this.app, this);
		this.addSettingTab(settingsTab);
		this.app.workspace.onLayoutReady(() => void settingsTab.refresh());

		for (const format of Object.keys(FORMATS) as Format[]) {
			this.addCommand({
				id: `export-${format}`,
				name: `Export to ${FORMATS[format].name}`,
				checkCallback: (checking) => {
					const file = this.app.workspace.getActiveFile();
					if (file?.extension !== 'md') return false;
					if (!checking) this.export(file, format);
					return true;
				},
			});
		}

		// Into the file the note went to last, as the same format, without the dialog.
		this.addCommand({
			id: 'export-again',
			name: 'Export again',
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				const last = file ? this.settings.exports[file.path] : undefined;
				if (!file || !last) return false;
				if (!checking) this.attempt(exportNote(this, file, last.format, last));
				return true;
			},
		});
		// A note keeps its last export when it moves, and loses it when it's deleted.
		this.registerEvent(
			this.app.vault.on('rename', (file, oldPath) => {
				const moved = movedExports(this.settings.exports, oldPath, file.path);
				if (JSON.stringify(moved) === JSON.stringify(this.settings.exports)) return;
				this.settings.exports = moved;
				void this.saveSettings();
			}),
		);
		this.registerEvent(
			this.app.vault.on('delete', (file) => {
				const kept = deletedExports(this.settings.exports, file.path);
				if (Object.keys(kept).length === Object.keys(this.settings.exports).length) return;
				this.settings.exports = kept;
				void this.saveSettings();
			}),
		);

		// Only where there's a note to write in.
		this.addCommand({ id: 'insert-citation', name: 'Insert citation', editorCallback: () => this.attempt(insertCitation(this)) });
		this.addCommand({ id: 'add-page', name: 'Add page to citation', editorCallback: () => this.attempt(addPage(this)) });
		this.addCommand({ id: 'toggle-author', name: 'Toggle author in citation', editorCallback: () => toggleAuthorAt(this) });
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
							.onClick(() => this.export(file, format)),
					);
				}
			}),
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	private export(file: TFile, format: Format) {
		this.attempt(exportNote(this, file, format));
	}

	/** Every failure becomes a notice. A rejection left unhandled is swallowed, and a command that failed looks like one that never started. */
	private attempt(done: Promise<void>) {
		done.catch((error: unknown) => {
			if (!(error instanceof ExportError)) console.error(error);
			new Notice(error instanceof Error ? error.message : String(error), 0);
		});
	}
}
