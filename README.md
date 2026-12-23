# Due Credit

**Export a note to Word, PDF or Markdown through pandoc, with its links turned into real citations.**

Works well with [Paper Trail](https://community.obsidian.md/plugins/paper-trail),
which turns your Zotero library into a reading queue, with a note for each
paper, and [In the Open](https://community.obsidian.md/plugins/in-the-open),
which publishes a note to your website. See
[Works well with](#10-works-well-with).

<br/>

![Obsidian Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=%23483699&label=Downloads&query=%24%5B%22due-credit%22%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json)
![Obsidian Compatibility](https://img.shields.io/badge/Obsidian-v1.13.0+-483699?logo=obsidian&style=flat-square)
![Desktop only](https://img.shields.io/badge/platform-desktop-483699?style=flat-square)
[![Checks](https://github.com/jorritvanderheide/obsidian-due-credit/actions/workflows/ci.yml/badge.svg)](https://github.com/jorritvanderheide/obsidian-due-credit/actions/workflows/ci.yml)
[![License: EUPL-1.2](https://img.shields.io/badge/license-EUPL--1.2-blue?style=flat-square)](LICENSE)

![A chapter in Obsidian with citation links, next to its PDF export opened in Obsidian, with the citations and the full reference list](https://raw.githubusercontent.com/jorritvanderheide/obsidian-due-credit/main/images/hero.png)

In your vault, a citation can simply be a link: `[[marsh2024]]`. It opens the
paper, shows a preview when you hover over it, and the paper's backlinks show
everywhere you cited it. But the moment your chapter has to go to your
supervisor as a Word file, that link means nothing. It's a dead link to a note
on your laptop.

Due Credit gets your writing out of the vault with its citations intact. It
runs [pandoc](https://pandoc.org) on your note to turn your links into real
citations, with a reference list in the citation style you choose. Anything
that only makes sense in Obsidian, like your comments and tags, stays behind.

<br/>

## 1 Installation

1. **Install pandoc,** which makes the file, from
   [pandoc.org/installing](https://pandoc.org/installing.html). Due Credit
   needs pandoc 3.6.4 or later, and it's tested with 3.13. On a computer where
   you can't install programs, as one your work manages, download pandoc's zip
   file instead, unpack it anywhere, and set the full path to `pandoc` under
   Settings → Due Credit → **Pandoc**.
2. **For PDF, also install a TeX distribution** that includes xelatex, such as
   [TeX Live](https://tug.org/texlive/) or [MiKTeX](https://miktex.org/). A TeX
   distribution is a large download. If you'd rather not, install
   [typst](https://typst.app/open-source/), a single small program, and Due
   Credit uses that instead. You can skip this if you only need Word or
   Markdown.
3. **For citations, export a `.bib` file from Zotero** with
   [Better BibTeX](https://retorque.re/zotero-better-bibtex/), a plugin for
   Zotero that its page explains how to install. Then, in Zotero, choose File →
   Export Library…, pick the format Better BibTeX, and tick Keep updated. Save
   it in your vault as `Literature/library.bib`, which is where Due Credit
   looks unless you tell it otherwise. Better BibTeX now updates the file
   every time you add a paper. With **Bibliography** left empty, links export
   as plain text.
4. **Install Due Credit.** In Obsidian, go to Settings → Community plugins →
   Browse, search for "Due Credit", and install and enable it. You can also
   find it on
   [its page in the plugin directory](https://community.obsidian.md/plugins/due-credit).

Due Credit needs Obsidian 1.13 or later, on desktop.

<br/>

## 2 Getting started

1. **Point Due Credit at your bibliography.** If you saved Better BibTeX's
   export as `Literature/library.bib` in your vault, as under
   [Installation](#1-installation), this is done already, because that's the
   default. Otherwise, set Settings → Due Credit → **Bibliography** to your
   `.bib` file. A file outside the vault works too, with a path starting with
   `/` or `~`.
2. **Cite something.** In a note, run **Insert citation** and pick a paper
   from your bibliography, or press Tab to add a page. It writes a link to
   the paper by its citation key:
   `Archives shape what can be known [[marsh2024]].` You can also type `@`,
   which opens a list of your papers, and then part of an author, title or
   key, like `@marsh`, to narrow it down. Typing the link yourself works just as well.
3. **Export it.** Run **Export to Word**, or right-click the note and choose
   **Export**, then **Word**. Pick where to save it, and open the file. The sentence now
   reads "Archives shape what can be known (Marsh 2024).", and there's a
   reference list at the end.

If a link is about to come out as plain text instead of a citation, Due Credit
tells you before it exports. See [Before the export](#74-before-the-export).

Due Credit cites from your `.bib`, and doesn't make a note for each paper. A
link cites the paper either way, note or not. For a note per paper, use
[Paper Trail](#101-paper-trail), or click the link to make one yourself.

<!-- SCREENSHOT images/export: the menu of a note, with Export open and Word, PDF and Markdown behind it -->

<br/>

## 3 Safety and quality

Due Credit reads your notes, and the only thing it writes in them is a citation
you ask for. An export only writes the file you pick in the save dialog. It
refuses any place inside your vault, so an export can never replace a note.
What you wrote for yourself never leaves. Comments are stripped, and only a
handful of properties, like the author and date, go into the file.
[Section 11](#11-network-and-file-disclosure) lists exactly what it reads and
writes.

It doesn't connect to the internet. The only program it starts is the pandoc
you installed.

The health report in Obsidian's plugin directory warns about two things. Both
are part of how the export works:

- *Shell Execution* is pandoc. Due Credit starts it directly, without a shell
  in between, and starts nothing else.
- *Direct Filesystem Access* is for what Obsidian can't do for a plugin. Due
  Credit reads your bibliography and citation style wherever you keep them,
  and checks that the files in your settings exist. For each export, it puts
  the files pandoc needs from Due Credit in a temporary folder, like its
  filters, the PDF font and the note's properties, and makes sure an export
  doesn't land in your vault.

Every change is tested. Every release is built in public on GitHub, and you
can check that the file you installed is the one GitHub built.
[Section 11.5](#115-how-releases-are-built) shows how.

<br/>

## Table of contents

- [4 Documentation](#4-documentation)
- [5 Features](#5-features)
- [6 How it works](#6-how-it-works)
- [7 Citations](#7-citations)
- [8 Commands](#8-commands)
- [9 Settings](#9-settings)
- [10 Works well with](#10-works-well-with)
- [11 Network and file disclosure](#11-network-and-file-disclosure)
- [12 Questions or issues?](#12-questions-or-issues)
- [13 Support](#13-support)
- [14 License](#14-license)

<br/>

## 4 Documentation

If you want to work on the plugin, or use its pandoc filter on its own:

- [**Architecture**](docs/architecture.md) - How the code is layered, how
  pandoc is run, and the order its filters run in.
- [**Pipeline**](https://codeberg.org/BW20/obsidian-citation-core/src/branch/main/docs/pipeline.md) - Every step from a note to pandoc's input,
  in order.
- [**Citations**](docs/citations.md) - Every link form that becomes a
  citation, how Insert citation writes them, footnote styles, and the
  agreement with Paper Trail.
- [**Settings**](docs/settings.md) - How settings are stored, and which pandoc
  arguments are refused and why.
- [**Development**](docs/development.md) - Setup, tests, the conformance
  check, and releases.
- [**Compatibility**](docs/compatibility.md) - What a release may and may not
  change, so your settings, hotkeys and notes keep working.

<br/>

## 5 Features

### 5.1 Exporting

- **Three formats** - Word, PDF and Markdown, from the command palette or a
  note's right-click menu.
- **Without opening the note** - Export any note from the file explorer or its
  tab.
- **A PDF that looks good** - Typeset with xelatex, or typst, on A4,
  left-aligned, in Open Sans, which comes with the plugin.
- **Embedded notes come along** - Write a chapter as `![[Method]]` and
  `![[Results]]`, and the export has their text, citations included.

### 5.2 Citations

- **Insert citation** - Pick a paper from your bibliography and get
  `[[citekey]]`, linked to the paper's note when it has one. Press Tab in the
  picker to add a page.
- **Type @ to cite** - Type `@` in a sentence, and a list of your papers
  opens. Go on typing, like `@marsh`, to narrow it down. Enter writes the same link as **Insert citation**, and
  Escape keeps what you typed. Shift+Enter writes it without the author, as
  typing `-@marsh` does, and `@marsh#12` gives page 12. An `@` inside a word,
  like an email address, or in code opens nothing.
- **Citations you can read** - In Live Preview and Reading view, `[[jacobs2024]]`
  shows as (Jacobs, 2024), in your **Citation style**, the way an export writes
  it. Under a footnote style it shows the footnote's number, `[2]`, the way
  Obsidian shows a footnote, and hovering shows the footnote. Your own
  footnotes get the export's numbers too. In source mode such a citation
  stays as written, raised and grey like a footnote. The note keeps the link,
  and putting the cursor on it shows the link again, to change it. A citation
  your style prints nothing for, as MLA does without the author or a page,
  shows as grey empty brackets, ( ).
- **Page numbers without retyping** - **Add page to citation** adds a page to
  a link you already wrote.
- **The author named in your sentence** - **Toggle author in citation** leaves
  the author out of a citation, so "Marsh [[marsh2024]] argues" comes out
  as "Marsh (2024) argues", and puts them back if you run it again.
- **Links become citations** - `[[marsh2024]]` becomes "(Marsh 2024)", with a
  reference list at the end.
- **Pages, prefixes and more** - Put a page, a word like "see", or anything
  else pandoc allows in a citation in the link's label.
- **Any citation style** - Any style Zotero has installed, such as `apa`, or a
  `.csl` file, including footnote styles.
- **Paper notes under any name** - A link to a note with a `citekey` property
  cites the key in it, whatever the note is called. The property is also
  what lets Due Credit warn you when Better BibTeX changes that key.
- **A warning before you export** - If a link would come out as plain text
  instead of a citation, Due Credit tells you first.

### 5.3 Private stays private

- **Comments stay behind** - `%%…%%` and `<!-- … -->` never leave the vault.
- **Only the properties that matter** - Tags and the rest of your properties
  stay out of the file.
- **No Obsidian leftovers** - Block IDs, tags and plugin blocks are left out.

### 5.4 Your institution's rules

- **Word template** - Use your university's or journal's styles for fonts,
  headings and margins.
- **A style and template per note** - A `csl` or `reference-doc` property
  gives one note a style or Word template of its own.
- **Your own pandoc arguments** - Add a table of contents, numbered sections,
  margins, a font, or a filter like pandoc-crossref.

<br/>

## 6 How it works

### 6.1 What happens to your note

Before pandoc runs, Due Credit removes or rewrites everything that only makes
sense inside Obsidian:

| In your note | In the export |
| --- | --- |
| `%%comment%%`, `<!-- comment -->` | Left out. They're for you. |
| `^abc123` block IDs | Left out. |
| An H1 on the first line | The document's title. Without one, the `title` property, then the file name. Every other heading moves up a level, unless the note uses H1 for its own sections. |
| Properties | Only `author`, `date`, `lang`, `abstract`, `keywords`, `subtitle` and `reference-section-title` go along. |
| `![[figure.png\|300]]`, `![[figure.png\|A chart\|300]]` | The image, 300 pixels wide. |
| `![A chart](figure.png)` | The image, wherever it is in your vault, as Obsidian finds it. |
| An image with `*Sales by month.*` on the line right under it | A figure, with "Sales by month." as its caption. An image on its own gets no caption: its alt text is for readers who can't see it. A Markdown export keeps the image and the line in italics as you wrote them. |
| `![[Method]]`, `![[Method#Sampling]]`, `![[Method#^abc123]]` | The text Obsidian shows there: the whole note, the heading with its section, or the paragraph or list item with that block ID. A whole note leaves out its H1 on the first line, which is its title, so a chapter fits under your own heading for it. The embedded note's properties and comments stay behind, like the note's own. |
| An embedded PDF or canvas, or an Excalidraw drawing | Left out. It only works inside your vault. So is `![](Notes.md)` or `![](paper.pdf)`, which Obsidian writes for an embed with wikilinks off. |
| `dataview`, `dataviewjs`, `tasks`, `query` and `base` blocks | Left out. Outside Obsidian, they'd only show their query. |
| `> [!note] Title` | A quote with the title in bold. A callout without a title is a plain quote. |
| One newline | A line break, as Obsidian shows it, unless you turned on strict line breaks. |
| A backslash, like `C:\path\x` | As written, as Obsidian shows it. Before a space, pandoc reads one as a space that doesn't break, so write `\\` for a backslash there. LaTeX meant for a PDF, like `\newpage`, goes in as `` `\newpage`{=latex} ``. |
| `[Smith](smith-2017.md)` or `[Smith](smith-2017)`, a Markdown link to a note | The same as `[[smith-2017\|Smith]]`, so a link to a paper note is a citation. |
| `==highlight==` | Highlighted in Word, PDF and Markdown. |
| `[^1]` and `^[inline]` footnotes | Footnotes, read the way Obsidian reads them. |
| A line of `#tags` | Left out. A tag in a sentence stays as its word: `#project/alpha` becomes "project/alpha". |

### 6.2 The reference list

The reference list is headed References, or Bibliography under a style that
cites in footnotes. To call it something else, like Literatuur in a Dutch text,
set `reference-section-title` in the note's properties.

Citations and the reference list arrive as ordinary text, in your citation
style. They aren't Zotero fields that update in Word, so a change goes in the
note, and you export again. See the
[FAQ](FAQ.md#can-i-update-the-citations-in-word-as-with-zoteros-word-plugin).

### 6.3 A style and template for one note

Your chapters go to your supervisor in APA, and a paper goes to a journal that
wants IEEE and its own Word template. Give that note two properties:

```yaml
csl: ieee
reference-doc: Templates/journal.docx
```

`csl` takes the name of a style Zotero has installed, like `apa`, or the
path to a `.csl` file, from your vault or starting with `/` or `~`. `reference-doc` takes a Word template, the way **Word template** does.
They count for that note's export only, and the settings stay as they are for
every other note. Neither property goes into the exported file.

<br/>

## 7 Citations

### 7.1 Writing a citation

A link becomes a citation when your bibliography has an entry with that key.
Everything pandoc can put in a citation goes in the link's label, around the
key:

| You write | It exports as |
| --- | --- |
| `[[marsh2024]]` | (Marsh 2024) |
| `[[marsh2024\|marsh2024, p. 12]]` | (Marsh 2024, 12) |
| `[[marsh2024\|see marsh2024, p. 12]]` | (see Marsh 2024, 12) |
| `[[marsh2024\|Marsh, p. 12]]` | (Marsh 2024, 12) |
| `[[marsh2024]]; [[okafor2019]]` | (Marsh 2024; Okafor 2019) |
| `[[My idea\|this idea]]` | this idea |

A link to one of your own notes isn't in your bibliography, so it exports as
its words, like the last row. Your reader gets the text, without a link that
leads nowhere. Pandoc's way of writing a citation, `[@marsh2024, p. 12]`, works
too.

Don't put your own parentheses around a citation. The export adds them, and
`([[marsh2024]])` would come out as "((Marsh 2024))".

### 7.2 Naming the author in your sentence

When your sentence already names the author, put a `-` against the key to
leave the author out of the citation:

| You write | It exports as |
| --- | --- |
| `Marsh [[marsh2024\|-marsh2024, p. 12]] argues` | Marsh (2024, 12) argues |
| `As @marsh2024 argues` | As Marsh (2024) argues |

To write the first form while you type, pick the paper with Shift+Enter:
`Marsh @marsh` and Shift+Enter gives `Marsh [[marsh2024|-marsh2024]]`. Starting
with `-@` instead of `@` does the same with Enter, and then Shift+Enter puts the
author back.

Under a style that cites in footnotes, this works a little differently. See
[Footnote styles](docs/citations.md#footnote-styles).

### 7.3 Paper notes

A paper note doesn't have to be named after its key. If the note
`Marsh (2024) The Quiet Archive` has `citekey: marsh2024` in its properties, a
link to it comes out as (Marsh 2024). And when Better BibTeX changes a key,
links made before still cite the paper, as soon as the note's property has the
new key. Until then, the check before an export lists those links, with the
key they most likely became when there's one close by.

The property is what makes that warning possible. To Due Credit, a note
without it is one of your own notes. If the note is named for its key, a link
to it still cites the paper. But when Better BibTeX changes that key, the link
exports as its words, and nothing warns you. A link to any other note without
the property exports as its words from the start.
[Paper Trail](https://community.obsidian.md/plugins/paper-trail) writes the
property for you.

### 7.4 Before the export

Before an export runs, Due Credit asks pandoc which links are about to come
out as plain text instead of a citation, and lists them:

- **A link to a paper note whose key isn't in your bibliography.** Usually
  Better BibTeX changed the key, or its auto-export hasn't run since you added
  the paper.
- **A link to no note at all, whose name isn't a key either.** For example, a
  paper you cited before its auto-export ran. A note you haven't written yet
  is only listed when its name is one word, like `[[Heidegger]]`, since no key
  has a space in it.

A link to a paper note without the **Citation key property** isn't listed,
because Due Credit can't tell it from a note of your own. If your paper notes
don't have the property, the settings tab says so.

When a key is close to one in your bibliography, like `marsh2024` next to
`marsh2024a`, the list says "did you mean marsh2024a?". You can export
anyway, or go and fix them first. A link to a note of your own is never listed.

For more, like footnote styles and using the filter with pandoc on its own, see
[Citations](docs/citations.md) in the docs and the [FAQ](FAQ.md).

<br/>

## 8 Commands

None of the commands come with a hotkey, so they won't clash with the ones
you already use. You can set your own in Settings → Hotkeys.

- `Due Credit: Insert citation` - Picks a paper from your bibliography and
  writes a link to it at the cursor. Tab instead of Enter asks for a page.
- `Due Credit: Add page to citation` - Adds a page to the citation at the
  cursor, or the one just before it. That's where the cursor ends up after you
  pick a note from Obsidian's `[[` suggestions.
- `Due Credit: Toggle author in citation` - Leaves the author out of the
  citation at the cursor, for when your sentence already names them. Run it
  again to put them back.
- `Due Credit: Export to Word` - A `.docx` with citations and a reference list.
- `Due Credit: Export to PDF` - The same, typeset with xelatex, or with typst
  when there's no TeX on your computer.
- `Due Credit: Export to Markdown` - Plain Markdown under its title, with
  citations, for pasting elsewhere.

Each export is also on a note's right-click menu, under **Export**, in the file
explorer or on its tab. That way you can export a note without opening it.

<br/>

## 9 Settings

**Pandoc**

| Setting | Default | |
| --- | --- | --- |
| **Pandoc** | `pandoc` | Due Credit runs the pandoc you installed, from [pandoc.org/installing](https://pandoc.org/installing.html). If you installed it, this can usually stay `pandoc`. If Due Credit doesn't find it, give its full path, which also works for pandoc's zip file on a computer where you can't install programs. A PDF also needs xelatex, which comes with any TeX distribution, or typst. |

**Citations**

| Setting | Default | |
| --- | --- | --- |
| **Bibliography** | `Literature/library.bib` | The `.bib` file that Better BibTeX's auto-export keeps up to date. A link to one of its keys, like `[[marsh2024]]`, exports as a citation, and any other link as its text. The file can be in your vault, or outside it with a full path, like `C:\Users\you\Zotero\library.bib`, or one starting with `~`. Leave it empty to export without citations. |
| **Citation style** | Chicago author-date (pandoc's own) | The styles Zotero has installed, by the names Zotero shows. To add one, install it in Zotero under Settings → Cite. For a `.csl` file Zotero doesn't have, choose **Another .csl file…** and pick it. A note with a `csl` property uses that style instead, and it can also name a `.csl` file. |
| **Cite with @** | On | Type `@` in a note, and a list of your papers opens to cite one from. Turn it off if you write `@` for other things, like handles. **Insert citation** works either way. |
| **Show citations as they read** | On | In Live Preview and Reading view, a link to a paper shows as its citation, like (Jacobs, 2024), the way an export writes it in your **Citation style**. Your **Pandoc arguments** aren't used for this. Under a footnote style it shows the footnote's number, and hovering shows the footnote. Your note keeps the link. Put the cursor on a citation to see the link and change it. It uses pandoc, so a citation you change shows its new words a moment after you stop typing. |
| **Citation key property** | `citekey` | The property that holds a paper note's citation key. A link to a note with one cites that key, whatever the note is called. When Better BibTeX changes a key, your links keep working once the property has the new one, and until then the check before an export lists the link. A paper note without the property isn't checked. Paper Trail writes `citekey`. |

**Exports**

| Setting | Default | |
| --- | --- | --- |
| **Word template** | Pandoc's own | A Word file with the fonts, headings and margins your university or journal wants, for Word exports to use. It can be in your vault, or outside it with a full path, like `C:\Users\you\Templates\thesis.docx`, or one starting with `~`. Leave it empty for pandoc's default styles. To make one from those, run `pandoc -o reference.docx --print-default-data-file reference.docx` and change the styles in Word. A note with a `reference-doc` property uses that template instead. |
| **Pandoc arguments** | None | Added to every export, like `--toc`, `--number-sections`, `-V geometry:margin=2.5cm` or `--filter pandoc-crossref`. A filter of yours runs after Due Credit's own and before the citations are formatted. Put quotes around a value with spaces. `~` is your home folder, and a relative path starts from your vault. Due Credit can't pass on an argument that changes where the file goes, how the note is read or the format, and if you add one, it says so here. |

A setting that has to agree with your vault or your computer says so right
under it, in the settings: a bibliography, Word template or style that isn't
there, a bibliography that isn't a `.bib` file, an argument Due Credit can't
pass on, or a citation key property no note has. Under **Pandoc**, it says
which pandoc and PDF engine it found, like "Found pandoc 3.13 at
/usr/bin/pandoc. A PDF goes through xelatex.", or what's wrong. Under
**Bibliography**, it says how many works it found, so you know it's the right
file. The settings look again when you change one, and when you close them,
so they're up to date the next time you open them.

A second bibliography, like a lab's group library, can go under **Pandoc
arguments** as `--bibliography=~/Zotero/lab.bib`. Its keys cite, and the check
before an export knows them. Insert citation and `@` only offer the papers in
**Bibliography**.

<br/>

## 10 Works well with

I made these too. Each one does one thing and works on its own, but they fit
together nicely.

### 10.1 Paper Trail

[Paper Trail](https://community.obsidian.md/plugins/paper-trail) turns your
Zotero library into a reading queue, with a note for each paper. With Better
BibTeX, each note is named after its citation key, and **Insert citation**
links to those notes, so every place you cite a paper turns up in its
backlinks.

With Better BibTeX, Paper Trail also gives each paper note the `citekey`
property, which keeps your citations working when Better BibTeX changes a key.
Without it, the notes have no key, so a link to one exports as plain text. And its **Insert
annotation** quotes a passage you highlighted, with a citation Due Credit
reads.

Paper Trail helps you read the papers, and Due Credit helps you cite them and
get the chapter out of your vault.

### 10.2 In the Open

[In the Open](https://community.obsidian.md/plugins/in-the-open) publishes a
note as a post on your own website, if your site takes
[Micropub](https://www.w3.org/TR/micropub/), an open standard for posting to a
website. It reads a note the same way Due Credit does, with the same code, and
turns your links into citations with a reference list.

Give both plugins the same **Bibliography** and **Citation style**. A chapter
you export and a blog post you publish from it then cite the same way, and
your comments stay behind in both.

### 10.3 Take the Floor

[Take the Floor](https://community.obsidian.md/plugins/take-the-floor) presents a note as slides, with
your speaker notes on your own screen. It reads a note the same way Due Credit does, with the same code,
so **Insert citation** writes the links it shows as citations.

Give both plugins the same **Bibliography** and **Citation style**. Your
chapter and your talk then cite the same way.

<br/>

## 11 Network and file disclosure

Due Credit runs entirely on your device. It never connects to the internet and
doesn't send anything anywhere.

### 11.1 What it reads

- **Notes:** The note you export, the notes it embeds, and the citation keys
  of the notes it links to. For **Insert citation** and `@`, the citation key property of your notes,
  to link to a paper's note. To show a citation as it reads, the note's `csl`
  and `lang` properties, and the citation key property of every note: once
  when Obsidian starts, and again for each note that changes, to notice a new
  key.
- **Bibliography:** The `.bib` file you set in **Bibliography**, when you
  export, when you insert a citation, while you search for one after `@`, to show
  citations as they read, and for the settings, to say how many works it holds. Due Credit and pandoc also read any `--bibliography` in **Pandoc
  arguments** when you export.
- **Citation style:** The one you chose from Zotero's styles folder
  (`~/Zotero/styles`), or the `.csl` file you picked with **Another .csl
  file…**, or the one a note's `csl` property names, or a path saved under
  **Citation style** before 2.0.0.
  For the settings, every style file in that folder, read for its name, for
  the list under **Citation style**.
- **Word template:** The `.docx` you set, if any, or the one a note's
  `reference-doc` property names.
- **Obsidian's settings:** Whether strict line breaks are on, from the vault's
  `app.json`.
- **The settings tab:** The properties of every note, to say when no note
  has your **Citation key property**. The settings read this, the
  bibliography and the styles when Obsidian starts, when you change a
  setting, and when you close them.
- **Your PATH:** each folder on it, and on a Mac the folders its installers
  use (`/usr/local/bin`, `/opt/homebrew/bin`, `/Library/TeX/texbin`), for
  pandoc, and for xelatex or typst to make a PDF with.

### 11.2 What it writes

Due Credit only writes in a note when you ask it to add or change a citation
at the cursor. It never writes anywhere else in your vault.

- **A citation:** at the cursor, when you run **Insert citation** or pick a
  paper after typing `@`, or a
  change to the citation there, when you run **Add page to citation** or
  **Toggle author in citation**.
- **The export:** Only the file you pick in the save dialog, never inside your
  vault.
- **Temporary files:** For each export, the files pandoc needs from Due
  Credit (its filters, a Markdown template and the PDF font), the note's
  properties, the citation keys of the paper notes it links to, and the
  report of the check before the export go in a temporary folder. They're
  removed afterwards.
  To show citations as they read, each run of pandoc gets a temporary folder
  of its own with the same filters, without the font, and a file with the
  note's `lang`, the citation keys of the notes it links to and every key in
  your bibliography. Pandoc's answer is written there too. The folder is
  removed when the run is done. The note's links go to pandoc directly, and
  aren't written to a file.

### 11.3 What it stores

- **Settings:** Its own `data.json` in the plugin folder, including the folder
  your last export went to.

### 11.4 What it runs

- **Pandoc:** The one you set in **Pandoc**, twice for each export: first a
  quick run that checks which links would come out as plain text, then the
  export itself. For a PDF, pandoc runs xelatex, or typst when there's no
  xelatex. To choose, Due Credit looks for both on your PATH. Before each
  export, Due Credit asks pandoc its version (`pandoc --version`), and the
  settings tab does too, to say which pandoc it found: when Obsidian starts,
  after you change a setting, and when you close the settings. With **Pandoc arguments**
  set, it also asks pandoc which files they would read (`pandoc --dump-args`).
  With **Show citations as they read** on, pandoc also runs on the links of a
  note you have open, in any view, with your bibliography and citation style:
  when the note opens, a moment after you change a link, and after a change
  to the bibliography, a setting or a citation key. Due Credit asks for its
  version first, and again after you change a setting or a run fails.
  Pandoc can read and write anything you can.

Nothing else runs.

When your note shows an image from the web, like `![](https://…/figure.png)`,
pandoc downloads it to put it in the file. That's how pandoc works, and it
only happens for images on the web.

### 11.5 How releases are built

Every change I push is built, checked with [ESLint](https://eslint.org/) and
the official [Obsidian ESLint plugin](https://github.com/obsidianmd/eslint-plugin),
and tested with [Vitest](https://vitest.dev/). Nix builds it a second time,
on its own.

Releases are built by GitHub Actions from the tagged code, after the same
checks. A release only goes out when its tag matches the version in
`manifest.json`, and every action it uses is pinned to an exact version. Each
release comes with a signed attestation from GitHub, which records what it
was built from. To check that the `main.js` you installed is the one GitHub
built:

```sh
gh attestation verify main.js --repo jorritvanderheide/obsidian-due-credit
```

The citation tests run through a real pandoc, always the same version, in
[obsidian-citation-core](https://codeberg.org/BW20/obsidian-citation-core),
which holds the citation code. A release only uses a version of it that
passed them, so a change in pandoc's output shows up as a failing test before
it reaches you.

<br/>

## 12 Questions or issues?

Have a look at the [FAQ](FAQ.md) first. It covers the things people run into
most, like a citation that comes out as plain text. If something still doesn't
work, or you have an idea, please
[open an issue](https://github.com/jorritvanderheide/obsidian-due-credit/issues/new/choose).
Found a security problem? Please report it privately, the way the
[security policy](SECURITY.md) explains.

The code lives on [Codeberg](https://codeberg.org/BW20/obsidian-due-credit),
with a copy on [GitHub](https://github.com/jorritvanderheide/obsidian-due-credit).

<br/>

## 13 Support

Due Credit is free. If it's useful to you and you'd like to give something
back, you can do that on Liberapay:

[![Donate](https://liberapay.com/assets/widgets/donate.svg)](https://liberapay.com/BW20)

<br/>

## 14 License

Copyright © 2026 Jorrit van der Heide. Licensed under the [EUPL-1.2](LICENSE).
Open Sans, from [`fonts/`](https://codeberg.org/BW20/obsidian-citation-core/src/branch/main/fonts) in obsidian-citation-core, is under the
[SIL Open Font License 1.1](https://codeberg.org/BW20/obsidian-citation-core/src/branch/main/fonts/OFL.txt).
