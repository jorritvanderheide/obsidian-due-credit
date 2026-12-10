// Pandoc arguments of your own: read from the setting, and kept from
// changing what Due Credit decides. Only Due Credit takes them, so this is
// Due Credit's, not the shared core's.

/**
 * The Pandoc arguments setting, as arguments: split at spaces, with quotes,
 * single or double, holding a value with spaces together, and `~` at the start
 * of a path as the home folder. A backslash is only a backslash, so a Windows
 * path is written as it is.
 */
export function splitArgs(value: string, home: string): string[] {
	const args: string[] = [];
	let arg: string | null = null;
	let quote: string | null = null;
	for (const char of value) {
		if (quote !== null) {
			if (char === quote) quote = null;
			else arg += char;
		} else if (char === '"' || char === "'") {
			quote = char;
			arg ??= '';
		} else if (/\s/.test(char)) {
			if (arg !== null) args.push(arg);
			arg = null;
		} else {
			arg = (arg ?? '') + char;
		}
	}
	if (arg !== null) args.push(arg);
	return args.map((each) => each.replace(/^~(?=[/\\]|$)/, home).replace(/^(--[\w-]+=)~(?=[/\\])/, `$1${home}`));
}

/**
 * Your arguments without `--natbib` and `--biblatex`, which chose LaTeX's
 * citation commands for the LaTeX export 1.x had and can be left in your
 * settings. Citeproc renders citations now, and a PDF would stop at a
 * bibliography its LaTeX never had.
 */
export function withoutCitationCommands(args: string[]): string[] {
	return args.filter((arg) => arg !== '--natbib' && arg !== '--biblatex');
}

// What Due Credit decides itself, or what would break a promise it makes, and
// why, by the options that do it: long ones by name, short ones with or
// without their value attached.
const REFUSED: [string[], string][] = [
	[['-o', '--output'], 'the save dialog picks where the file goes, and keeps it out of your vault'],
	[['-f', '-r', '--from', '--read'], 'Due Credit reads the note the way Obsidian writes it'],
	[['-t', '-w', '--to', '--write'], 'the export command you run picks the format'],
	[['-d', '--defaults'], 'a defaults file could change everything Due Credit sets up, including where the file goes'],
	[['--extract-media', '--log'], 'it writes a file of its own, and that file could end up in your vault'],
	[['-h', '--help', '-v', '--version', '-D', '--print-default-template', '--print-default-data-file', '--print-highlight-style', '--list-input-formats', '--list-output-formats', '--list-extensions', '--list-highlight-languages', '--list-highlight-styles', '--dump-args', '--bash-completion'], "it only prints something, and doesn't export anything"],
];

/** Pandoc's short options that take a value: in a bundle, the rest of it is the value. */
const VALUED = new Set(['f', 'r', 't', 'w', 'o', 'M', 'd', 'V', 'H', 'B', 'A', 'F', 'L', 'T', 'c', 'D']);

/**
 * Whether an argument gives pandoc an option, as pandoc reads it. A long one
 * by its name or any part of it from the start, since pandoc takes one that
 * names only that option, and turns down one that names several. A short one
 * anywhere in a bundle, `-sd x.yaml` being `-s -d x.yaml`, up to the first
 * that takes a value, whose value is the rest: `-Mdate=2024` is no `-d`.
 */
function gives(arg: string, option: string): boolean {
	if (arg.startsWith('--')) {
		const name = arg.slice(2).split('=')[0] ?? '';
		return option.startsWith('--') && name !== '' && option.startsWith(`--${name}`);
	}
	if (!arg.startsWith('-') || option.startsWith('--')) return false;
	for (const letter of arg.slice(1)) {
		if (`-${letter}` === option) return true;
		if (VALUED.has(letter)) return false;
	}
	return false;
}

/**
 * Pandoc's long options that take a value, written in full. Pandoc takes the
 * word after one without `=` as its value, whatever it starts with:
 * `--pdf-engine-opt -shell-escape` gives xelatex `-shell-escape`, and is no
 * `-h`. One missing here only means its value is checked as an option.
 */
const VALUED_LONG = new Set([
	'--pdf-engine-opt', '--pdf-engine', '--metadata', '--metadata-file', '--variable', '--filter', '--lua-filter',
	'--template', '--csl', '--bibliography', '--reference-doc', '--resource-path', '--include-in-header',
	'--include-before-body', '--include-after-body', '--toc-depth', '--number-offset', '--top-level-division',
	'--shift-heading-level-by', '--wrap', '--columns', '--dpi', '--highlight-style', '--syntax-highlighting',
	'--syntax-definition', '--data-dir', '--css', '--citation-abbreviations', '--reference-location', '--id-prefix',
	'--slide-level', '--tab-stop', '--eol', '--default-image-extension', '--indented-code-classes', '--track-changes',
	'--email-obfuscation', '--title-prefix', '--request-header', '--abbreviations', '--markdown-headings',
]);

/** Whether the word after `arg` is its value: a long option above, or a bundle that ends in a short one that takes one, `-V`. */
function takesValue(arg: string): boolean {
	if (arg.startsWith('--')) return VALUED_LONG.has(arg);
	if (!arg.startsWith('-') || arg === '-') return false;
	const letters = arg.slice(1);
	const valued = [...letters].findIndex((letter) => VALUED.has(letter));
	return valued === letters.length - 1;
}

/** The first argument Due Credit will not pass on, and why, or null. An option's value is no option. */
export function refused(args: string[]): { arg: string; why: string } | null {
	for (let i = 0; i < args.length; i++) {
		const arg = args[i]!;
		// `""`, which pandoc would take for a file to export instead of the note.
		if (arg === '') return { arg: '""', why: 'pandoc would read an empty argument as a file to export instead of the note' };
		for (const [options, why] of REFUSED) {
			if (options.some((option) => gives(arg, option))) return { arg, why };
		}
		if (takesValue(arg)) i++;
	}
	return null;
}

/**
 * The files pandoc would read instead of the note, from `pandoc --dump-args`
 * with the extra arguments: the output on its first line, then the inputs, `-`
 * for standard input. A word pandoc does not take as an option's value is a
 * file to read, and the export would be of that file.
 */
export function inputFiles(dump: string): string[] {
	return dump
		.split(/\r?\n/)
		.slice(1)
		.map((line) => line.trim())
		.filter((line) => line !== '' && line !== '-');
}


/**
 * The bibliographies your own arguments give pandoc, with `--bibliography`, or
 * as metadata with `-M bibliography=…`, written however pandoc takes them, so
 * the export can check them as it checks the setting's. Pandoc reads the
 * metadata ones only when no `--bibliography` is given, in `args` or by the
 * plugin itself (`given`).
 */
export function bibliographiesIn(args: string[], given = false): string[] {
	const options: string[] = [];
	const metadata: string[] = [];
	args.forEach((arg, at) => {
		if (gives(arg, '--bibliography')) {
			const value = arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : args[at + 1];
			if (value) options.push(value);
			return;
		}
		if (!gives(arg, '--metadata') && !gives(arg, '-M')) return;
		// The value is attached, `-Mkey=…`, `-sMkey=…` or `--metadata=key=…`, or
		// the next argument. `gives` found the M before any letter taking a value.
		const attached = arg.startsWith('--') ? (arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : '') : arg.slice(arg.indexOf('M') + 1);
		const value = attached || args[at + 1] || '';
		const bibliography = /^bibliography[=:](.+)$/.exec(value)?.[1];
		if (bibliography) metadata.push(bibliography);
	});
	return options.length > 0 || given ? options : metadata;
}
