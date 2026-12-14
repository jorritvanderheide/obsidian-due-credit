import { describe, expect, it } from 'vitest';
import { bibliographyProblem, choosePdfEngine, citationInputs, exportInputs, isWebAddress, lostToAsk, missingNoteFile, noteOverrides, noteStylePath, type Where } from '../src/core/inputs';

describe('choosePdfEngine', () => {
	const on = (...names: string[]) => (name: string) => (names.includes(name) ? `/bin/${name}` : null);

	it('takes xelatex, then typst, then says there is none', () => {
		expect(choosePdfEngine([], on('xelatex', 'typst'))).toEqual({ kind: 'found', engine: 'xelatex' });
		expect(choosePdfEngine([], on('typst'))).toEqual({ kind: 'found', engine: 'typst' });
		expect(choosePdfEngine([], on())).toEqual({ kind: 'none' });
	});

	it('leaves it to an engine of yours, found or not', () => {
		expect(choosePdfEngine(['--pdf-engine=lualatex'], on())).toEqual({ kind: 'yours' });
	});
});

describe('noteOverrides', () => {
	it('reads a note’s own style and Word template', () => {
		expect(noteOverrides({ csl: ' ieee ', 'reference-doc': 'Templates/journal.docx', title: 'T' })).toEqual({ csl: 'ieee', referenceDoc: 'Templates/journal.docx' });
	});

	it('reads null for what a note leaves out, leaves empty, or gives as anything but text', () => {
		expect(noteOverrides({ csl: '', 'reference-doc': ['a.docx'] })).toEqual({ csl: null, referenceDoc: null });
		expect(noteOverrides(null)).toEqual({ csl: null, referenceDoc: null });
	});
});

describe('noteStylePath', () => {
	it('looks a bare name up among Zotero’s styles, and a path up from the vault', () => {
		expect(noteStylePath('apa', '/v', '/home/ann')).toBe('/home/ann/Zotero/styles/apa.csl');
		expect(noteStylePath('Styles/journal.csl', '/v', '/home/ann')).toBe('/v/Styles/journal.csl');
		expect(noteStylePath('~/styles/j.csl', '/v', '/home/ann')).toBe('/home/ann/styles/j.csl');
	});
});

describe('missingNoteFile', () => {
	it('names the property, the file and the setting that takes over without it', () => {
		expect(missingNoteFile('csl', '/v/x.csl')).toBe("This note's csl property asks for a citation style at /v/x.csl, and there's no file there. Fix the property, or take it out to use Settings → Due Credit → Citation style.");
	});
});


describe('isWebAddress', () => {
	it('is an address with a scheme, and no path, on Windows either', () => {
		expect(isWebAddress('https://www.zotero.org/styles/apa')).toBe(true);
		expect(isWebAddress('apa')).toBe(false);
		expect(isWebAddress('C:\\Styles\\apa.csl')).toBe(false);
		expect(isWebAddress('C:/Styles/apa.csl')).toBe(false);
	});
});

describe('bibliographyProblem', () => {
	it('says when the file is of another kind, or not there, and nothing when it is a .bib that is', () => {
		expect(bibliographyProblem('/z/lib.json', () => true)).toContain("lib.json isn't one");
		expect(bibliographyProblem('C:\\Zotero\\lib.json', () => true)).toContain("lib.json isn't one");
		expect(bibliographyProblem('/z/lib.bib', () => false)).toContain("There's no bibliography at /z/lib.bib");
		expect(bibliographyProblem('/z/lib.bib', () => true)).toBeNull();
	});
});

describe('exportInputs', () => {
	const files = new Set(['/v/lib.bib', '/v/uni.docx', '/v/journal.docx', '/home/a/Zotero/styles/apa.csl', '/home/a/Zotero/styles/ieee.csl']);
	const where = (programs: string[] = ['xelatex', 'typst']): Where => ({ vault: '/v', home: '/home/a', exists: (path) => files.has(path), onPath: (name) => (programs.includes(name) ? `/bin/${name}` : null) });
	const settings = { bibliography: 'lib.bib', csl: 'apa', referenceDoc: 'uni.docx', extraArgs: '' };

	it('takes the settings’ files, and the Word template only for Word', () => {
		expect(exportInputs('docx', settings, null, where())).toEqual({ bibliography: '/v/lib.bib', csl: '/home/a/Zotero/styles/apa.csl', referenceDoc: '/v/uni.docx', extra: [], bibliographies: ['/v/lib.bib'] });
		expect(exportInputs('md', settings, null, where())).toMatchObject({ referenceDoc: null });
	});

	it('takes a note’s own style and template over the settings’', () => {
		expect(exportInputs('docx', settings, { csl: 'ieee', 'reference-doc': 'journal.docx' }, where())).toMatchObject({ csl: '/home/a/Zotero/styles/ieee.csl', referenceDoc: '/v/journal.docx' });
	});

	it('says what is missing, the note’s first', () => {
		expect(exportInputs('docx', settings, { csl: 'mla' }, where())).toEqual({ problem: expect.stringContaining("This note's csl property") as unknown });
		expect(exportInputs('docx', { ...settings, referenceDoc: 'gone.docx' }, null, where())).toEqual({ problem: expect.stringContaining("There's no Word template at /v/gone.docx") as unknown });
		expect(exportInputs('docx', { ...settings, bibliography: 'lib.json' }, null, where())).toEqual({ problem: expect.stringContaining("isn't one") as unknown });
	});

	it('finds a style path from the vault, the setting’s as a note’s, and says a web address plainly', () => {
		const styled = new Set([...files, '/v/Styles/journal.csl']);
		const at = { ...where(), exists: (path: string) => styled.has(path) };
		expect(exportInputs('docx', { ...settings, csl: 'Styles/journal.csl' }, null, at)).toMatchObject({ csl: '/v/Styles/journal.csl' });
		expect(exportInputs('docx', settings, { csl: 'https://www.zotero.org/styles/apa' }, at)).toEqual({ problem: expect.stringContaining("This note's csl property is a web address") as unknown });
		expect(exportInputs('docx', { ...settings, csl: 'https://www.zotero.org/styles/apa' }, null, at)).toEqual({ problem: expect.stringContaining('Citation style is a web address') as unknown });
	});

	it('exports without citations with no bibliography set', () => {
		expect(exportInputs('md', { ...settings, bibliography: '' }, null, where())).toMatchObject({ bibliography: null });
	});

	it('checks a bibliography under Pandoc arguments as it checks the setting’s', () => {
		expect(exportInputs('docx', { ...settings, bibliography: '', extraArgs: '--bibliography=~/Zotero/lib.json' }, null, where())).toEqual({ problem: expect.stringContaining('/home/a/Zotero/lib.json as a bibliography') as unknown });
		expect(exportInputs('md', { ...settings, bibliography: '', extraArgs: '--bibliography=lib.bib' }, null, where())).toMatchObject({ bibliographies: ['/v/lib.bib'] });
		expect(exportInputs('md', { ...settings, bibliography: '', extraArgs: '-M bibliography=~/lab.bib' }, null, where())).toEqual({ problem: expect.stringContaining("give /home/a/lab.bib as a bibliography, and there's no file there") as unknown });
		expect(exportInputs('md', { ...settings, bibliography: '' }, null, where())).toMatchObject({ bibliographies: [] });
	});

	it('refuses an argument that changes what Due Credit decides', () => {
		expect(exportInputs('docx', { ...settings, extraArgs: '--toc -o x.docx' }, null, where())).toEqual({ problem: expect.stringContaining('Your Pandoc arguments include -o') as unknown });
	});

	it('leaves out LaTeX citation commands, left in your arguments from the LaTeX export, for the check and every format', () => {
		for (const format of ['docx', 'pdf', 'md'] as const) {
			expect(exportInputs(format, { ...settings, extraArgs: '--biblatex --toc --natbib' }, null, where())).toMatchObject({ extra: ['--toc'] });
		}
	});

	it('picks xelatex, then typst, for a PDF, and none for an engine of yours', () => {
		expect(exportInputs('pdf', settings, null, where())).toMatchObject({ pdfEngine: 'xelatex' });
		expect(exportInputs('pdf', settings, null, where(['typst']))).toMatchObject({ pdfEngine: 'typst' });
		expect(exportInputs('pdf', settings, null, where([]))).toEqual({ problem: expect.stringContaining('A PDF needs xelatex') as unknown });
		expect(exportInputs('pdf', { ...settings, extraArgs: '--pdf-engine=lualatex' }, null, where([]))).not.toHaveProperty('pdfEngine');
	});
});

describe('citationInputs', () => {
	const files = new Set(['/v/lib.bib', '/home/a/Zotero/styles/apa.csl']);
	const where: Where = { vault: '/v', home: '/home/a', exists: (path) => files.has(path), onPath: () => null };
	const settings = { bibliography: 'lib.bib', csl: 'apa', referenceDoc: '', extraArgs: '--toc' };

	it("takes an export's files, without your Pandoc arguments", () => {
		expect(citationInputs(settings, null, where)).toMatchObject({ bibliography: '/v/lib.bib', csl: '/home/a/Zotero/styles/apa.csl', extra: [] });
	});

	it("tells a problem with the note's own style, and not one the settings tab shows", () => {
		expect(citationInputs(settings, { csl: 'mla' }, where)).toEqual({ problem: expect.stringContaining("This note's csl property") as unknown, tell: true });
		expect(citationInputs({ ...settings, bibliography: 'gone.bib' }, { csl: 'mla' }, where)).toEqual({ problem: expect.stringContaining('gone.bib') as unknown, tell: false });
		expect(citationInputs({ ...settings, csl: 'gone' }, null, where)).toMatchObject({ tell: false });
	});
});

describe('lostToAsk', () => {
	const lost = { papers: ['a'], unresolved: ['b', 'c'] };

	it('counts every lost link when there is a bibliography, an empty one too', () => {
		expect(lostToAsk({ bibliographies: ['/v/empty.bib'] }, lost)).toBe(3);
		expect(lostToAsk({ bibliographies: ['/v/lib.bib'] }, { papers: [], unresolved: [] })).toBe(0);
	});

	it('asks about none without a bibliography, where every link is meant as its words', () => {
		expect(lostToAsk({ bibliographies: [] }, lost)).toBe(0);
	});
});
