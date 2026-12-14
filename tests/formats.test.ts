import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterAll, describe, expect, it } from 'vitest';
import { withFiles } from 'obsidian-citation-core';
import { documentMetadata, MARKDOWN_TEMPLATE, pandocArgs, pdfEngineIn, propertiesOf, type Format, type Run } from '../src/core/formats';

describe('propertiesOf', () => {
	it('reads a set of keys as it is, and anything else as none', () => {
		expect(propertiesOf({ csl: 'apa' })).toEqual({ csl: 'apa' });
		expect(propertiesOf(null)).toEqual({});
		expect(propertiesOf(undefined)).toEqual({});
		expect(propertiesOf('text')).toEqual({});
	});
});

describe('documentMetadata', () => {
	it('takes the title from the heading first, then the property, then the name', () => {
		expect(documentMetadata({ title: 'Property' }, 'Heading', 'name', false).title).toBe('Heading');
		expect(documentMetadata({ title: 'Property' }, null, 'name', false).title).toBe('Property');
		expect(documentMetadata({ title: ' ' }, null, 'name', false).title).toBe('name');
		expect(documentMetadata(null, null, 'name', false).title).toBe('name');
	});

	it('passes on only the keys pandoc uses, so vault metadata stays out of the file', () => {
		const metadata = documentMetadata({ tags: ['secret'], reading: 'queued', lang: 'nl', author: ['A', 'B'] }, 'T', 'n', false);
		expect(metadata).toEqual({ title: 'T', 'reference-section-title': 'References', lang: 'nl', author: ['A', 'B'] });
	});

	it('lets a note head its references in its own language', () => {
		expect(documentMetadata({ 'reference-section-title': 'Bronnen' }, null, 'n', false)['reference-section-title']).toBe('Bronnen');
	});

	it('heads the list Bibliography under a style that cites in footnotes', () => {
		expect(documentMetadata(null, null, 'n', true)['reference-section-title']).toBe('Bibliography');
		expect(documentMetadata({ 'reference-section-title': 'Bronnen' }, null, 'n', true)['reference-section-title']).toBe('Bronnen');
	});
});

describe('pdfEngineIn', () => {
	it('reads the engine your arguments name, the last one, by its name', () => {
		expect(pdfEngineIn(['--toc', '--pdf-engine=typst'])).toBe('typst');
		expect(pdfEngineIn(['--pdf-engine', 'C:\\TeX\\bin\\LuaLaTeX.exe'])).toBe('lualatex');
		expect(pdfEngineIn(['--pdf-engine=xelatex', '--pdf-engine=/opt/typst'])).toBe('typst');
		expect(pdfEngineIn(['--toc'])).toBeNull();
	});
});

describe('pandocArgs', () => {
	const run: Run = { obsidian: '/tmp/o.lua', filter: '/tmp/f.lua', afterCiteproc: '/tmp/a.lua', template: '/tmp/t.md', fonts: '/tmp/fonts', metadata: '/tmp/m.json', bibliography: '/v/lib.bib', csl: null, hardLineBreaks: false, referenceDoc: null, extra: [], resourcePath: '/v', output: '/out/n.docx' };

	it('runs the filter before citeproc, which can only cite what the filter made', () => {
		const args = pandocArgs('docx', run);
		expect(args.indexOf('--lua-filter=/tmp/f.lua')).toBeLessThan(args.indexOf('--citeproc'));
		expect(args[0]).toBe('--from=markdown+wikilinks_title_after_pipe+mark+lists_without_preceding_blankline-yaml_metadata_block-simple_tables-multiline_tables-blank_before_blockquote-blank_before_header-implicit_figures-raw_tex');
		expect(args.indexOf('--lua-filter=/tmp/o.lua')).toBeLessThan(args.indexOf('--lua-filter=/tmp/f.lua'));
		expect(args).toContain('--metadata-file=/tmp/m.json');
		expect(args.at(-1)).toBe('--output=/out/n.docx');
	});

	it('clears the paths after citeproc, which is the last to need them', () => {
		const args = pandocArgs('docx', run);
		expect(args.indexOf('--lua-filter=/tmp/a.lua')).toBeGreaterThan(args.indexOf('--citeproc'));
	});

	it('reads one newline as a line break when Obsidian does', () => {
		expect(pandocArgs('docx', { ...run, hardLineBreaks: true })[0]).toMatch(/^--from=markdown\+wikilinks_title_after_pipe\+mark\+lists_without_preceding_blankline\+hard_line_breaks-/);
		expect(pandocArgs('docx', run)[0]).not.toContain('hard_line_breaks');
	});

	it('passes a Word template to a Word export only', () => {
		expect(pandocArgs('docx', { ...run, referenceDoc: '/t/uni.docx' })).toContain('--reference-doc=/t/uni.docx');
		expect(pandocArgs('pdf', { ...run, referenceDoc: '/t/uni.docx' }).some((arg) => arg.startsWith('--reference-doc'))).toBe(false);
		expect(pandocArgs('docx', run).some((arg) => arg.startsWith('--reference-doc'))).toBe(false);
	});

	it('puts your arguments after its own options and before citeproc', () => {
		const args = pandocArgs('pdf', { ...run, extra: ['--pdf-engine=lualatex', '--filter', 'pandoc-crossref'] });
		expect(args).not.toContain('--pdf-engine=xelatex');
		expect(args.indexOf('--filter')).toBeGreaterThan(args.indexOf('--lua-filter=/tmp/f.lua'));
		expect(args.indexOf('--filter')).toBeLessThan(args.indexOf('--citeproc'));
		expect(args.at(-1)).toBe('--output=/out/n.docx');
	});

	it('passes a style when there is one', () => {
		expect(pandocArgs('docx', { ...run, csl: '/s/apa.csl' })).toContain('--csl=/s/apa.csl');
	});

	it('makes PDF with xelatex', () => {
		expect(pandocArgs('pdf', run)).toContain('--pdf-engine=xelatex');
	});

	it('makes PDF with typst when asked, in Open Sans on A4, without LaTeX’s lines', () => {
		const args = pandocArgs('pdf', { ...run, pdfEngine: 'typst' });
		expect(args).toContain('--pdf-engine=typst');
		expect(args).toContain('--variable=mainfont=Open Sans');
		expect(args).toContain('--pdf-engine-opt=--font-path=/tmp/fonts');
		expect(args).toContain('--variable=papersize=a4');
		expect(args.some((arg) => arg.startsWith('--variable=header-includes') || arg.startsWith('--variable=mainfontoptions'))).toBe(false);
	});

	it('follows an engine of yours, with LaTeX’s lines only for a LaTeX one', () => {
		const typst = pandocArgs('pdf', { ...run, extra: ['--pdf-engine=/usr/bin/typst'] });
		expect(typst.filter((arg) => arg.startsWith('--pdf-engine='))).toEqual(['--pdf-engine=/usr/bin/typst']);
		expect(typst.some((arg) => arg.startsWith('--variable=header-includes'))).toBe(false);
		expect(pandocArgs('pdf', { ...run, extra: ['--pdf-engine', 'lualatex'] })).toContain('--variable=header-includes=\\raggedright');
		expect(pandocArgs('pdf', { ...run, extra: ['--pdf-engine=weasyprint'] }).some((arg) => arg.startsWith('--variable'))).toBe(false);
	});

	it('sets a PDF in Open Sans from the folder it was written to', () => {
		const args = pandocArgs('pdf', run);
		expect(args).toContain('--variable=mainfont=OpenSans');
		expect(args).toContain('--variable=mainfontoptions=Path={\\detokenize{/tmp/fonts/}}');
		expect(pandocArgs('pdf', { ...run, fonts: 'C:\\Users\\JANEDO~1\\Temp\\fonts' })).toContain('--variable=mainfontoptions=Path={\\detokenize{C:/Users/JANEDO~1/Temp/fonts/}}');
		expect(pandocArgs('docx', run).some((arg) => arg.startsWith('--variable'))).toBe(false);
	});

	it('sets a PDF left-aligned, with one space after a full stop', () => {
		const args = pandocArgs('pdf', { ...run, extra: ['-V', 'mainfont=Arial'] });
		expect(args).toEqual(expect.arrayContaining(['--variable=header-includes=\\frenchspacing', '--variable=header-includes=\\raggedright']));
		expect(args.some((arg) => arg.startsWith('--variable=header-includes=') && arg.includes('\\@makefntext[1]{\\dc@makefntext{\\raggedright#1}}'))).toBe(true);
		expect(pandocArgs('docx', run).some((arg) => arg.includes('header-includes'))).toBe(false);
	});

	it('leaves the font to you when you choose one', () => {
		const set = (extra: string[]) => pandocArgs('pdf', { ...run, extra }).includes('--variable=mainfont=OpenSans');
		for (const extra of [['-V', 'mainfont=Arial'], ['-Vmainfont=Arial'], ['--variable=mainfont:Arial'], ['--variable', 'mainfont=Arial'], ['-M', 'mainfont=Arial'], ['--metadata=mainfont=Arial']]) {
			expect(set(extra)).toBe(false);
		}
		expect(set(['-V', 'mainfontoptions=Scale=0.9'])).toBe(true);
	});

	it('sets a PDF on A4 paper, unless you choose a size', () => {
		const a4 = (extra: string[]) => pandocArgs('pdf', { ...run, extra }).includes('--variable=papersize=a4');
		expect(a4([])).toBe(true);
		for (const extra of [['-V', 'papersize=letter'], ['-Vpapersize=letter'], ['--variable=papersize:letter'], ['--variable', 'papersize=letter'], ['-M', 'papersize=letter']]) {
			expect(a4(extra)).toBe(false);
		}
	});

	it('keeps pandoc syntax out of a Markdown export', () => {
		expect(pandocArgs('md', run).find((arg) => arg.startsWith('--to='))).toMatch(/^--to=markdown\+mark-.*-raw_html-raw_attribute-header_attributes$/);
	});

	it('puts a Markdown export under its title, References too', () => {
		const args = pandocArgs('md', run);
		expect(args).toEqual(expect.arrayContaining(['--standalone', '--template=/tmp/t.md', '--shift-heading-level-by=1']));
		expect(pandocArgs('docx', run).some((arg) => arg.startsWith('--template') || arg.startsWith('--shift'))).toBe(false);
	});

	it('exports without a bibliography when there is none', () => {
		expect(pandocArgs('md', { ...run, bibliography: null }).some((arg) => arg.startsWith('--bibliography'))).toBe(false);
	});
});

function installed(program = 'pandoc'): boolean {
	try {
		execFileSync(program, ['--version']);
		return true;
	} catch {
		return false;
	}
}

const dir = mkdtempSync(join(tmpdir(), 'due-credit-formats-'));
const bib = join(dir, 'library.bib');
writeFileSync(bib, '@article{a,\n  author = {A, Ann},\n  title = {First},\n  year = {2024}\n}\n');
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A note exported as Due Credit exports it, with the core's filters and font written out as for an export, read back from `name`. */
function exported(format: Format, input: string, name: string, own: Partial<Run> = {}): Promise<Buffer> {
	const output = join(dir, name);
	return withFiles({ metadata: {}, citationKeys: {} }, { 'markdown.template': MARKDOWN_TEMPLATE }, async (files) => {
		const args = pandocArgs(format, { ...files, template: files['markdown.template'], bibliography: bib, csl: null, hardLineBreaks: false, referenceDoc: null, extra: [], resourcePath: dir, output, ...own });
		execFileSync('pandoc', args, { input, stdio: ['pipe', 'pipe', 'ignore'] });
		return readFileSync(output);
	});
}

describe.skipIf(!installed())('a Markdown export', () => {
	it('has the title on top as a heading, from the template, and the citation formatted', async () => {
		const output = join(dir, 'titled.md');
		// The title as `prepare` hands it over: lifted out of the body, into the metadata.
		await withFiles({ metadata: { title: 'On archives' }, citationKeys: {} }, { 'markdown.template': MARKDOWN_TEMPLATE }, async (files) => {
			const args = pandocArgs('md', { ...files, template: files['markdown.template'], bibliography: bib, csl: null, hardLineBreaks: false, referenceDoc: null, extra: [], resourcePath: dir, output });
			execFileSync('pandoc', args, { input: 'As shown [[a]].\n', stdio: ['pipe', 'pipe', 'ignore'] });
		});
		expect(readFileSync(output, 'utf8').replace(/\r\n/g, '\n')).toMatch(/^# On archives\n\nAs shown \(A 2024\)\./);
	});
});

describe.skipIf(!installed())('a Word template', () => {
	it('is taken for a Word export', async () => {
		const reference = join(dir, 'reference.docx');
		execFileSync('pandoc', ['-o', reference, '--print-default-data-file', 'reference.docx']);
		const docx = await exported('docx', 'As shown [[a]].\n', 'templated.docx', { referenceDoc: reference });
		expect(docx.subarray(0, 2).toString()).toBe('PK');
	});
});

describe.skipIf(!installed() || !installed('typst'))('a PDF through typst', () => {
	it('comes out, citations and all, in Open Sans', async () => {
		const pdf = await exported('pdf', 'As [[a]] shows, *italic* and **bold**.\n', 'typst.pdf', { pdfEngine: 'typst' });
		expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
		expect(pdf.toString('latin1')).toMatch(/OpenSans/);
	});
});

describe.skipIf(!installed() || !installed('xelatex'))('a PDF', () => {
	/** The fonts a PDF embeds, which it names when uncompressed. */
	const embedded = async (extra: string[]) => {
		const pdf = await exported('pdf', 'Plain, *italic*, **bold** and ***both***.\n', 'set.pdf', { extra: [...extra, '--pdf-engine-opt=-output-driver=xdvipdfmx -z0'] });
		return [...pdf.toString('latin1').matchAll(/\/FontName\s*\/[A-Z]{6}\+([\w-]+)/g)].map((match) => match[1]).sort();
	};

	it('is set in the bundled Open Sans', async () => {
		expect(await embedded([])).toEqual(['OpenSans-Bold', 'OpenSans-BoldItalic', 'OpenSans-Italic', 'OpenSans-Regular']);
	}, 60000);

	it('is set in a font of yours instead', async () => {
		expect(await embedded(['-V', 'mainfont=lmroman10-regular.otf'])).toEqual(['LMRoman10-Regular']);
	}, 60000);

	// Pandoc loads footnotehyper for a table, which reads how footnotes are set.
	it('has left-aligned footnotes, in a table too, under any class', async () => {
		for (const documentclass of ['article', 'scrartcl']) {
			const pdf = await exported('pdf', 'Text.[^1]\n\n| a | b |\n|---|---|\n| cell[^2] | x |\n\n[^1]: A note.\n\n[^2]: In a table.\n', 'footnotes.pdf', { extra: ['-V', `documentclass=${documentclass}`] });
			expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
		}
	}, 60000);
});
