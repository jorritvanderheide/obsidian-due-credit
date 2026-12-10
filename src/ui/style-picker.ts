// Pick a citation style from the ones Zotero has installed, by the title
// Zotero shows, for the citation style setting, which takes its file name.
import { FuzzySuggestModal, type App, type FuzzyMatch } from 'obsidian';
import type { Style } from 'obsidian-citation-core';

class StylePicker extends FuzzySuggestModal<Style> {
	constructor(
		app: App,
		private readonly styles: Style[],
		private readonly picked: (style: Style) => void,
	) {
		super(app);
		this.setPlaceholder('Search the styles Zotero has installed');
		this.emptyStateText = 'No installed style matches.';
	}

	getItems(): Style[] {
		return this.styles;
	}

	getItemText(style: Style): string {
		return `${style.title} ${style.name}`;
	}

	/** The title, and under it the name the setting will hold. */
	renderSuggestion(match: FuzzyMatch<Style>, el: HTMLElement): void {
		el.createDiv({ text: match.item.title });
		el.createEl('small', { text: match.item.name });
	}

	onChooseItem(style: Style): void {
		this.picked(style);
	}
}

export function pickStyle(app: App, styles: Style[], picked: (style: Style) => void): void {
	new StylePicker(app, styles, picked).open();
}
