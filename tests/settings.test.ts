import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SETTINGS_VERSION, citationSettings, loadSettings, startFolder } from '../src/core/settings';

describe('loadSettings', () => {
	it('fills in defaults', () => {
		expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
	});

	it('trims, because a stray space in a path is a silent miss', () => {
		expect(loadSettings({ bibliography: ' ~/Zotero/library.bib ' }).bibliography).toBe('~/Zotero/library.bib');
	});

	it('falls back when an address is blanked, rather than pointing at nothing', () => {
		expect(loadSettings({ pandocPath: ' ', keyProperty: '' })).toMatchObject({ pandocPath: 'pandoc', keyProperty: 'citekey' });
		expect(loadSettings({ citeOnAt: false }).citeOnAt).toBe(false);
		expect(loadSettings({ citeOnAt: 'no' }).citeOnAt).toBe(true);
		expect(loadSettings({ showCitations: false }).showCitations).toBe(false);
	});

	it('keeps an empty bibliography, style and last folder, where empty is an answer', () => {
		expect(loadSettings({ bibliography: '', csl: '', lastFolder: '', referenceDoc: '' })).toMatchObject({ bibliography: '', csl: '', lastFolder: '', referenceDoc: '' });
		expect(loadSettings(null).referenceDoc).toBe('');
		expect(loadSettings(null).extraArgs).toBe('');
		expect(loadSettings({ extraArgs: ' --toc ' }).extraArgs).toBe('--toc');
	});

	it('drops what is not a string, and keys it does not know', () => {
		const settings = loadSettings({ csl: 3, retired: true });
		expect(settings.csl).toBe('');
		expect(settings).not.toHaveProperty('retired');
	});

	it('stamps the current version', () => {
		expect(loadSettings({ version: 0 }).version).toBe(SETTINGS_VERSION);
	});
});

// `data.json` as each released version saved it: every key, written whole by
// `saveData(this.settings)` after a change in the tab or an export. Whenever
// the stored shape changes, add a fixture named after the last version that
// wrote the old one, and keep the older fixtures. 1.0.0 to 1.9.1 wrote the
// first shape, and 2.0.0 to 2.1.0 the second.
const SAVED = {
	'1.0.0': {
		version: 1,
		pandocPath: '/usr/local/bin/pandoc',
		outputFolder: '~/Thesis',
		lastFolder: '/home/a/Supervisor',
		bibliography: '~/Zotero/library.bib',
		literatureFolder: 'Papers',
		keyProperty: 'citationKey',
		csl: 'apa',
		referenceDoc: 'Templates/university.docx',
		extraArgs: '--toc --number-sections',
	},
	'1.3.1': {
		version: 1,
		pandocPath: 'pandoc',
		outputFolder: '~/Documents',
		lastFolder: '',
		bibliography: '',
		literatureFolder: 'Literature',
		keyProperty: 'citekey',
		csl: '',
		referenceDoc: '',
		extraArgs: '-V papersize=letter',
	},
	'2.1.0': {
		version: 1,
		pandocPath: 'pandoc',
		lastFolder: '',
		bibliography: 'Literature/library.bib',
		keyProperty: 'citekey',
		csl: 'apa',
		referenceDoc: '',
		extraArgs: '',
		citeOnAt: false,
	},
};

describe('settings saved by a released version', () => {
	it('1.0.0 loads with every choice 2.0.0 still has kept, and the output and papers folders dropped', () => {
		expect(loadSettings(SAVED['1.0.0'])).toEqual({
			version: SETTINGS_VERSION,
			pandocPath: '/usr/local/bin/pandoc',
			lastFolder: '/home/a/Supervisor',
			bibliography: '~/Zotero/library.bib',
			keyProperty: 'citationKey',
			csl: 'apa',
			referenceDoc: 'Templates/university.docx',
			extraArgs: '--toc --number-sections',
			citeOnAt: true,
			showCitations: true,
		});
	});

	it('1.3.1 loads with every choice kept, empty ones too', () => {
		expect(loadSettings(SAVED['1.3.1'])).toEqual({
			...DEFAULT_SETTINGS,
			bibliography: '',
			extraArgs: '-V papersize=letter',
		});
	});

	it('2.1.0 loads with every choice kept, and citations shown as they read', () => {
		expect(loadSettings(SAVED['2.1.0'])).toEqual({ ...DEFAULT_SETTINGS, csl: 'apa', citeOnAt: false, showCitations: true });
	});
});

describe('startFolder', () => {
	const settings = loadSettings({ lastFolder: '/home/a/Supervisor' });

	it('opens where the last export went', () => {
		expect(startFolder(settings, () => true, '/home/a/Documents')).toBe('/home/a/Supervisor');
	});

	it('falls back to the Documents folder once that folder is gone, and before the first export', () => {
		expect(startFolder(settings, () => false, 'C:\\Users\\a\\OneDrive\\Documents')).toBe('C:\\Users\\a\\OneDrive\\Documents');
		expect(startFolder(loadSettings(null), () => true, '/home/a/Documents')).toBe('/home/a/Documents');
	});
});

describe('the style list\'s Another .csl file…', () => {
	it('never loads as a style, which would leave nothing to pick again', () => {
		expect(loadSettings({ csl: '<another .csl file>' }).csl).toBe('');
		expect(loadSettings({ csl: '/home/a/styles/journal.csl' }).csl).toBe('/home/a/styles/journal.csl');
	});
});

describe('citationSettings', () => {
	it('changes with what a shown citation depends on, and not with the last export folder', () => {
		const settings = loadSettings(null);
		expect(citationSettings({ ...settings, lastFolder: '/home/a/Out' })).toBe(citationSettings(settings));
		expect(citationSettings({ ...settings, csl: 'apa' })).not.toBe(citationSettings(settings));
		expect(citationSettings({ ...settings, keyProperty: 'key' })).not.toBe(citationSettings(settings));
	});
});
