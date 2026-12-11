# Security policy

## Supported versions

Security fixes go into the latest release of Due Credit. Older releases don't
get separate fixes, so please update before you report.

## Reporting a problem

Please don't open a public issue for a security problem. Report it privately
through GitHub instead:

https://github.com/jorritvanderheide/obsidian-due-credit/security/advisories/new

Include the Due Credit, Obsidian and pandoc versions, your operating system,
and the steps to reproduce it. I'll look into your report before anything about
it is made public.

## What counts

Due Credit does only a few things:

- It runs the pandoc you installed on the note you export, twice: a quick run
  that checks the citations, then the export. It first asks pandoc for its
  version, and the settings tab asks too, to say which pandoc it found. With
  Pandoc arguments set, it asks pandoc which files they would read
  (`--dump-args`).
- With Show citations as they read on, it runs pandoc on the links of a note
  you have open, in any view, with your bibliography and citation style: when
  the note opens, a moment after a link changes, and after a change to the
  bibliography, a setting or a citation key. It asks pandoc for its version
  first, and again after a setting changes or a run fails.
- It reads that note, the notes it embeds, the citation keys of the notes it
  links to, your bibliography and any under Pandoc arguments, your citation
  style and Word template or the ones a note's `csl` and `reference-doc`
  properties name, whether strict line breaks are on in your vault's settings, and the folders
  on your PATH, and on a Mac the folders its installers use, to find pandoc,
  and xelatex or typst for a PDF. Insert citation and typing
  `@` read the citation key property of your notes. Showing citations as
  they read reads your bibliography and citation style, the note's `csl` and
  `lang` properties, and the citation key property of every note, once when
  Obsidian starts and again for each note that changes, to notice a new key. The settings tab reads
  the properties of every note, your bibliography to count its works, and
  every style file in Zotero's styles folder, for the names in its list of
  citation styles.
- It writes the file you pick in the save dialog, never inside your vault,
  and a citation at the cursor when you insert or change one. For each
  export, and each run that shows citations as they read, it writes the files
  pandoc needs to a temporary folder and removes them afterwards.
- It stores its settings in its own `data.json`, including the folder your
  last export went to.
- It never connects to the internet.

[Section 11 of the README](README.md#11-network-and-file-disclosure) has the
details. Anything that does one of these is a security problem:

- makes Due Credit run a program other than pandoc,
- makes it write somewhere you didn't choose,
- lets the text of a note make pandoc write or run anything, or read
  anything beyond what the note shows and embeds and the style and Word
  template its `csl` and `reference-doc` properties name,
- or makes Due Credit connect to the internet.

The plugin directory's health report warns that Due Credit executes programs
and uses the filesystem directly. Those are pandoc and the files above, as
[section 3 of the README](README.md#3-safety-and-quality) explains.

What you add yourself under **Pandoc arguments**, such as your own filter, runs
with your permission and isn't covered. Pandoc downloading an image
your note shows from the web isn't either: that's how pandoc works, as section 11
of the README says. Problems in pandoc itself aren't covered: please report
those to [pandoc](https://github.com/jgm/pandoc).

A bug that exports the wrong text, or leaves something out, is serious too, but
it isn't secret. Please report it as a normal issue, so others can see it.
