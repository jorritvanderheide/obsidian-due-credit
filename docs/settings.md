# Settings

The settings shape, defaults and loading are in `src/core/settings.ts`.

## Shape

| Key | Default | Empty means |
| --- | --- | --- |
| `version` | `1` | |
| `pandocPath` | `pandoc` | The default |
| `lastFolder` | `''` | No export yet: the dialog opens in your Documents folder, as the system knows it. Remembered, not shown in the tab. |
| `bibliography` | `Literature/library.bib` | Export without citations. One `.bib` file. |
| `keyProperty` | `citekey` | The default |
| `csl` | `''` | Pandoc's default, Chicago author-date. The tab sets it from a list of Zotero's styles (the core's `styleChoices`), by file name, or the full path to the `.csl` file picked with **Another .csl file…** (`ANOTHER_STYLE`, never stored itself); a path saved before stays a choice. |
| `referenceDoc` | `''` | Pandoc's own Word styles |
| `extraArgs` | `''` | No arguments of your own |
| `citeOnAt` | `true` | A boolean: whether typing `@` opens the list of works to cite. Anything else saved reads as the default. |

`loadSettings` builds a fresh object from the keys it knows, so a key nothing
reads anymore is dropped. Values are trimmed, because a stray space in a path is
a silent miss. A blanked address falls back to its default, except where empty
is an answer (the right-hand column).

1.x also stored `outputFolder` and `literatureFolder`. 2.0.0 reads neither, and
they're gone from `data.json` the first time it saves.

## Paths

A path setting is relative to the vault, or absolute, or starts with `~` for
the home folder (`settingPath`, `expandHome`). A citation style without a slash
is looked up in Zotero's styles folder, `~/Zotero/styles/<name>.csl`
(`cslPath`), and one with a slash is read the way a path setting is
(`stylePath`).

A setting that has to agree with something outside the plugin says when it
doesn't, in a line under it in the settings tab: a bibliography, Word template
or style that isn't there, a bibliography that isn't a `.bib` (`isBibFile`), a
refused argument, and a key property no note has. The lines under Pandoc,
Bibliography, Citation style and Citation key property are the core's
(`pandocStatus`, `bibliographyStatus`, `styleStatus`, `keyPropertyStatus`),
so every plugin says the same. The line about the PDF engine and the one
about a style given as a web address are Due Credit's own. An export stops
with a sentence when the bibliography, Word template or style isn't there, or
the bibliography isn't a `.bib`.

## Pandoc

`pandoc`, the default, or empty, is the pandoc on the PATH, and on macOS in
the folders its installers use, which an app started from the Dock doesn't
see (`findOnPath`, in the core's `core/installed.ts`). Any other value is used
as it is (`pandocExecutable`). Without a pandoc, the default says to set its
full path or install one, and a path says "Couldn't find pandoc at …". A
pandoc that doesn't start, most often a folder named where the program should
be, says "Couldn't run pandoc at …" (`unstarted`, in the core's `pandoc.ts`).
There's no built-in pandoc any more.

The settings tab says under **Pandoc** which pandoc it found, with its
version, and which PDF engine a PDF goes through when your arguments name
none, or what's wrong. Under **Bibliography** it says how many works the file
holds, and under the others what doesn't agree with your computer or vault.
All of it is worked out together (`refresh` in `src/ui/settings-tab.ts`):
when Obsidian has read the vault, half a second after a setting changes, and
when the tab closes, since opening it builds nothing. Only the latest run is
shown. It runs pandoc, so it isn't done on every rebuild of the tab.

## Pandoc arguments

The one setting that isn't an address. `splitArgs` reads it: split at spaces,
quotes keep a value with spaces together, a backslash is only a backslash (so a
Windows path is written as it is), and `~` at the start of a path is the home
folder.

The arguments go after Due Credit's own, so yours win, and before citeproc, so a
filter of yours runs before citations are rendered. A relative path is read
from the vault. The check before an export gets your arguments too, so a
`--bibliography` of yours counts there (`checkArgs`).

Some are refused (`refused` in `src/core/arguments.ts`), because they'd change what
Due Credit decides or break a promise it makes:

| Refused | Why |
| --- | --- |
| `-o`, `--output` | The save dialog decides where the export goes, and that it isn't in the vault. |
| `-f`, `-r`, `--from`, `--read` | The note is read the way Obsidian writes it. |
| `-t`, `-w`, `--to`, `--write` | The export command decides the format. |
| `-d`, `--defaults` | A defaults file can set any of the above. |
| `--extract-media`, `--log` | They write a file of their own, which could be in the vault. |
| `--help`, `--version`, `--print-default-data-file` and the like | They print something and export nothing. |
| `""`, an empty argument | Pandoc would read it as a file to export instead of the note. |

The word after an option that takes a value is its value, as pandoc reads it,
and isn't checked as an option: `--pdf-engine-opt -shell-escape` passes. The
long options this knows are `VALUED_LONG`; the value of one it doesn't know
is checked like any other word.

On top of that, pandoc is asked what it makes of your arguments (`--dump-args`),
and a word it would read as an input file is refused too: the export would be
of that file instead of the note.

`--natbib` and `--biblatex`, left from the LaTeX export 1.x had, are taken out
(`withoutCitationCommands`): every format renders citations with citeproc, and
a PDF would stop at them.

## Changing the shape

Settings written by a released version exist in other people's vaults.

- **Adding** a key with a default needs nothing.
- **Removing** a key needs nothing: the loader drops keys it doesn't know.
- **Renaming** a key, or changing what it means, needs the old key read and
  carried over in `loadSettings`, and `SETTINGS_VERSION` bumped. Add a test in
  `tests/settings.test.ts` that loads the old shape.

## What may be a setting

Addresses, not opinions: where pandoc is, which Word template, bibliography,
key property and style. How a note becomes a document
is the product, and stays in code.

Two settings aren't addresses. **Pandoc arguments** are your own, below. **Cite
with @** turns the `@` list off, for someone who writes `@` for other things:
it changes nothing about an export, only whether typing a character opens a
list.
