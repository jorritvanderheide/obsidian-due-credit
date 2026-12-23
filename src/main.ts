import { MarkdownView, Notice, Plugin, TFile } from 'obsidian';
import { ExportError, failureMessage } from 'obsidian-citation-core';
import { addPage, insertCitation, toggleAuthorAt } from './commands/cite';
import { exportNote } from './commands/export';
import { FORMATS, type Format } from './core/formats';
import { EXPORT_SUBMENU, useGroup } from './core/menu-groups';
import { citationSettings, loadSettings, type Settings } from './core/settings';
import { CitationSuggest } from './ui/citation-suggest';
import { CitationRenderer } from './commands/render-citations';
import { shownCitations, showInReading } from './ui/shown-citations';
import { SettingsTab } from './ui/settings-tab';

export default class DueCredit extends Plugin {
	settings!: Settings;
	private renderer!: CitationRenderer;
	/** Whether citations were shown as they read when the settings were last saved. */
	private showing = true;
	/** The settings that change what a citation shows, as `citationSettings` gives them, when they were last saved. */
	private words = '';

	async onload() {
		this.settings = loadSettings(await this.loadData());
		this.renderer = new CitationRenderer(this);
		this.showing = this.settings.showCitations;
		this.words = citationSettings(this.settings);
		const settingsTab = new SettingsTab(this.app, this);
		this.addSettingTab(settingsTab);
		// Obsidian builds the tab when it's added, before the vault is read, and
		// opening it doesn't build it again: what it says about pandoc, the files
		// and the notes is worked out once they're there.
		this.app.workspace.onLayoutReady(() => {
			void settingsTab.refresh();
			this.renderer.learnKeys(this.app.vault.getMarkdownFiles().map((file) => ({ path: file.path, frontmatter: this.app.metadataCache.getFileCache(file)?.frontmatter })));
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

		this.registerEditorExtension(shownCitations(this, this.renderer));
		this.registerMarkdownPostProcessor(showInReading(this, this.renderer, (cleanup) => this.register(cleanup)));
		// Reading view draws a note once, and again when the note is saved: it
		// draws again here when the note's answers went out of date, as after a
		// change to the bibliography or a setting.
		this.renderer.listen((path, outdated) => {
			if (outdated) this.redrawReading(path);
		});
		this.registerEvent(this.app.vault.on('rename', (file, from) => this.renderer.renamed(from, file.path)));
		this.registerEvent(this.app.vault.on('delete', (file) => this.renderer.deleted(file.path)));
		// A note's own style, or a paper note's citation key, can change what citations show.
		this.registerEvent(this.app.metadataCache.on('changed', (file, _data, cache) => this.renderer.noteChanged(file.path, cache.frontmatter)));

		this.registerEvent(
			this.app.workspace.on('file-menu', (menu, file) => {
				if (!(file instanceof TFile) || file.extension !== 'md') return;
				// One Export row with the formats behind it, shared with Take the
				// Floor's slides (`core/menu-groups.ts`). Where a menu can't do that,
				// a row per format among Obsidian's own actions, as it was.
				const group = useGroup(menu, 'output.export', EXPORT_SUBMENU);
				for (const format of Object.keys(FORMATS) as Format[]) {
					menu.addItem((item) =>
						item
							.setTitle(group ? FORMATS[format].name : `Export to ${FORMATS[format].name}`)
							.setIcon('file-output')
							.setSection(group ?? 'action')
							.onClick(() => this.attempt(exportNote(this, file, format))),
					);
				}
			}),
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
		// Only what changes a citation's words: an export saves its folder too.
		const words = citationSettings(this.settings);
		if (words !== this.words) {
			this.words = words;
			this.renderer.settingsChanged();
		}
		if (this.settings.showCitations !== this.showing) {
			this.showing = this.settings.showCitations;
			this.redrawReading(null);
		}
	}

	onunload() {
		this.renderer.unload();
		// Obsidian's own drawing comes back.
		this.redrawReading(null);
	}

	/** Draw Reading view again for the note at `path`, or every note for null. */
	private redrawReading(path: string | null): void {
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (view instanceof MarkdownView && view.getMode() === 'preview' && (path === null || view.file?.path === path)) view.previewMode.rerender(true);
		});
	}

	/**
	 * Every failure becomes a notice. A rejection left unhandled is swallowed,
	 * and a command that failed looks like one that never started. A failure
	 * Due Credit wrote a sentence for says it; any other is a bug, said as
	 * one, with what it was at the end.
	 */
	private attempt(done: Promise<void>) {
		done.catch((error: unknown) => {
			if (!(error instanceof ExportError)) console.error(error);
			new Notice(failureMessage(error, 'Due Credit'), 0);
		});
	}
}
