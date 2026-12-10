import { execFileSync } from 'child_process';
import { describe, expect, it } from 'vitest';
import { bibliographiesIn, inputFiles, refused, splitArgs } from '../src/core/arguments';

function installed(program = 'pandoc'): boolean {
	try {
		execFileSync(program, ['--version']);
		return true;
	} catch {
		return false;
	}
}

describe('splitArgs', () => {
	it('reads ~\\ as the home folder too, as Windows writes it', () => {
		expect(splitArgs('--csl=~\\styles\\apa.csl ~\\x', 'C:\\Users\\a')).toEqual(['--csl=C:\\Users\\a\\styles\\apa.csl', 'C:\\Users\\a\\x']);
	});

	it('splits at spaces, keeping a quoted value together', () => {
		expect(splitArgs(' --toc  -V "geometry:margin=2.5cm" -M \'title=A B\' ', '/home/a')).toEqual(['--toc', '-V', 'geometry:margin=2.5cm', '-M', 'title=A B']);
		expect(splitArgs('', '/home/a')).toEqual([]);
		expect(splitArgs('-M title=""', '/home/a')).toEqual(['-M', 'title=']);
	});

	it('reads ~ at the start of a path as the home folder, and a backslash as itself', () => {
		expect(splitArgs('--lua-filter=~/f.lua --filter ~/bin/x --csl=C:\\s\\apa.csl a~b', '/home/a')).toEqual([
			'--lua-filter=/home/a/f.lua',
			'--filter',
			'/home/a/bin/x',
			'--csl=C:\\s\\apa.csl',
			'a~b',
		]);
	});
});

describe('refused', () => {
	it('refuses what Due Credit decides, with or without a value attached', () => {
		for (const arg of ['-o', '-oout.docx', '--output=x.docx', '-f', '-fmarkdown', '--from=gfm', '--read', '-t', '-tdocx', '--to=html', '-w', '-d', '--defaults=x.yaml', '--extract-media=m', '--log=l.json', '--help', '-v', '--list-extensions=markdown', '--dump-args', '-D']) {
			expect(refused(['--toc', arg])?.arg).toBe(arg);
		}
	});

	it('passes on everything else, including options that only look alike', () => {
		expect(refused(['--toc', '--toc-depth=2', '-V', 'x=1', '-N', '--number-sections', '--filter', 'pandoc-crossref', '--pdf-engine=lualatex', '--top-level-division=chapter', '-M', 'lang=nl'])).toBeNull();
	});

	it('reads the word after an option that takes a value as its value, as pandoc does', () => {
		expect(refused(['--pdf-engine-opt', '-shell-escape'])).toBeNull();
		expect(refused(['-V', '-o', '--toc'])).toBeNull();
		expect(refused(['-sV', 'x=1', '-o', 'out.docx'])?.arg).toBe('-o');
		expect(refused(['--toc', '-o', 'out.docx'])?.arg).toBe('-o');
		expect(refused(['--pdf-engine-opt=-shell-escape', '-o'])?.arg).toBe('-o');
	});

	it('refuses an empty argument, which pandoc would export instead of the note, but not an empty value', () => {
		expect(refused(['--toc', ''])).toEqual({ arg: '""', why: expect.stringContaining('an empty argument') as unknown });
		expect(refused(['-V', ''])).toBeNull();
	});

	it('says why', () => {
		expect(refused(['-o', 'x'])?.why).toContain('save dialog');
	});

	// Pandoc takes a long option by any prefix that names only it, and reads
	// short options run together, `-sd x.yaml`, as each of them.
	it('refuses an option shortened, or bundled after a flag', () => {
		for (const arg of ['--extr=m', '--ou=x.docx', '--defa=x.yaml', '--outp', '-sd', '-sdx.yaml', '-Nd', '-Cso', '-psto', '-sr']) {
			expect(refused([arg])?.arg).toBe(arg);
		}
	});

	it('reads the rest of a bundle after an option that takes a value as that value', () => {
		expect(refused(['-Mdate=2024', '-Vdocumentclass=book', '-Lfilter-to.lua', '-T', 'dot', '-Ffoo'])).toBeNull();
	});

	// Options for the runtime pandoc runs on, like +RTS -N4 for speed, go through:
	// refusing them would stop exports that worked, and the ones that write a file
	// do no more than a --lua-filter of yours could.
	it('passes on options for the runtime pandoc runs on', () => {
		expect(refused(['+RTS', '-N4', '-RTS'])).toBeNull();
	});
});

describe('inputFiles', () => {
	it('reads the files after the output, and not standard input', () => {
		expect(inputFiles('-\n-\n')).toEqual([]);
		expect(inputFiles('-\nnotes.md\n')).toEqual(['notes.md']);
	});
});

describe.skipIf(!installed())('the options Due Credit refuses', () => {
	// A refused option is matched by any start of its name, the way pandoc reads
	// it. An option of pandoc's own whose whole name is such a start would be
	// turned down for nothing: pandoc's own list says there is none.
	it('include no other option pandoc has, by its whole name', () => {
		const ours = ['output', 'from', 'read', 'to', 'write', 'defaults', 'extract-media', 'log', 'help', 'version', 'print-default-template', 'print-default-data-file', 'print-highlight-style', 'list-input-formats', 'list-output-formats', 'list-extensions', 'list-highlight-languages', 'list-highlight-styles', 'dump-args', 'bash-completion'];
		const listed = [...execFileSync('pandoc', ['--help'], { encoding: 'utf8' }).matchAll(/--([a-z][a-z-]*)/g)].map((match) => match[1] ?? '');
		expect(listed.length).toBeGreaterThan(100);
		expect(listed.filter((name) => !ours.includes(name) && refused([`--${name}`]) !== null)).toEqual([]);
		const short = [...execFileSync('pandoc', ['--help'], { encoding: 'utf8' }).matchAll(/^\s+-([A-Za-z])\b/gm)].map((match) => match[1] ?? '');
		expect(short.filter((letter) => !'ofrtwdhvD'.includes(letter) && refused([`-${letter}`]) !== null)).toEqual([]);
		expect(short).toContain('M');
	});
});

describe.skipIf(!installed())('arguments of your own', () => {
	const dump = (args: string[]) => execFileSync('pandoc', ['--dump-args', ...args]).toString();

	it('are options and their values, which pandoc reads as no file', () => {
		expect(inputFiles(dump(['--toc', '-V', 'geometry:margin=1in', '--filter', 'x', '-N']))).toEqual([]);
	});

	it('give away a word pandoc would read in place of the note', () => {
		expect(inputFiles(dump(['--toc', 'notes.md']))).toEqual(['notes.md']);
	});
});


describe('bibliographiesIn', () => {
	it('finds one given as metadata too, in a bundle as well', () => {
		expect(bibliographiesIn(['-M', 'bibliography=/d.bib', '-Mbibliography=/e.bib', '--metadata=bibliography:/f.bib', '-M', 'lang=nl'])).toEqual(['/d.bib', '/e.bib', '/f.bib']);
		expect(bibliographiesIn(['-sM', 'bibliography=/g.bib', '-sMbibliography=/h.bib', '-sMlang=nl'])).toEqual(['/g.bib', '/h.bib']);
	});

	it('leaves out the metadata ones when a --bibliography is given, as pandoc ignores them then', () => {
		expect(bibliographiesIn(['-M', 'bibliography=/d.bib', '--bibliography=/a.bib'])).toEqual(['/a.bib']);
		expect(bibliographiesIn(['-M', 'bibliography=/d.bib'], true)).toEqual([]);
	});

	it('finds every bibliography your arguments give, however the option is written', () => {
		expect(bibliographiesIn(['--toc', '--bibliography=/a.bib', '--bibliography', '/b.bib', '--biblio=/c.json', '-M', 'x=1'])).toEqual(['/a.bib', '/b.bib', '/c.json']);
		expect(bibliographiesIn(['--toc', '--biblatex'])).toEqual([]);
	});
});
