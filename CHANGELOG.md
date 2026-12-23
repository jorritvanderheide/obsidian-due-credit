# Changelog

What changed in each release of Due Credit, newest first. What counts as
breaking is in [Compatibility](docs/compatibility.md).

## Unreleased

- **One Export row on a note's menu.** Right-click a note and choose
  **Export**, then Word, PDF or Markdown. The three exports used to be three
  rows among Obsidian's own, mixed with other plugins' items. With Take the
  Floor 0.8.0 or newer, its slides export is behind the same row.

## 2.3.1

- When Due Credit can't read the citation style, it says so, and what to do.
  Before, it said this was a bug.
- The FAQ says how to cite only from one Zotero collection.
- In Live Preview, a citation of a paper whose note you haven't made yet
  looks the way Obsidian shows a link to a missing note, as it already did in
  Reading view. Before, it looked like a link to a note that's there.

## 2.3.0

- **Toggle author in citation** puts the author back on a citation written
  `-@key`, and leaves the author out of one typed with `.md`, like
  `[[marsh2024.md]]`. Before, it did nothing to `-@key`, and wrote
  `-marsh2024.md`, which an export didn't read as leaving the author out. A
  link it wrote that way toggles back. **Add page to citation** leaves `.md`
  out of the name it writes too.
- When Due Credit can't find xelatex or typst, Settings → Due Credit says what
  an export says: install one, and restart Obsidian so it sees it. Before, it
  only said that neither was found.
- Insert citation with no bibliography set points to Settings → Due Credit →
  **Bibliography**, where it used to say "the Due Credit settings".
- When **Bibliography** names a file that isn't a `.bib`, the line under the
  setting now says "Point it at Better BibTeX's .bib export", the way In the
  Open and Take the Floor say it. It used to name the setting you were
  already looking at.
- An export from the file menu takes the note as it is in the editor, also
  when the note is open in a pane you're not working in. Before, only the
  active pane counted, and an export from another one could miss what you
  typed in the last couple of seconds.

## 2.2.3

- **Table cells.** A citation in a table cell shows as it reads while you edit
  the cell too. A cell no longer takes the citation of a link with the same
  target in another cell, and your own footnotes in a table get the export's
  numbers while you're not editing it.
- **Tables and callouts in Live Preview** show their citations as they read
  as soon as the note opens, and again when a citation changes. They could
  show the bare key until you clicked into them.

## 2.2.2

- **Citations in tables and callouts** show as they read in Live Preview too,
  where they showed as links until you clicked into them.

## 2.2.1

- **Citations while you type.** A citation's new words show as soon as
  pandoc has them, also while you're still typing, where they waited for you
  to pause. A change to a note's `csl` or `lang` runs pandoc once less.

## 2.2.0

- **Citations you can read.** In Live Preview and Reading view, a link to a
  paper now shows as its citation, like (Jacobs, 2024), the way an export
  writes it in your citation style. Under a footnote style it shows the
  footnote's number, `[2]`, the way Obsidian shows a footnote, counted the
  way the export counts them, and hovering shows the footnote. Your own
  footnotes get the export's numbers too. In source mode such a citation
  stays as written, raised and grey like a footnote. Your note keeps the link
  as it is. A citation your style prints nothing for, as MLA does without the
  author or a page, shows as grey empty brackets, ( ). Put the cursor on a
  citation to see the link and change it. To see the links as before, turn
  off Settings → Due Credit → **Show citations as they read**.
- **Shift+Enter** in the list that opens after `@` writes the citation
  without the author, so you no longer have to go back and type `-@`. After
  `-@`, Shift+Enter puts the author back. Shift+click does the same.

## 2.1.0

- **Citation style** ends with **Another .csl file…**, which opens a file
  dialog. Pick a style Zotero doesn't have, or one in the `styles` folder of a
  Zotero data folder you moved. Before, only a note's `csl` property could
  name such a file.
- **Citation key property**'s note, when no note has the property, ends
  "isn't caught by the check for lost citations", where it said "before an
  export". The same words are in the message for a check that went wrong,
  which also says it's a bug. The other citation plugins show these
  messages too, so they no longer name an export.

## 2.0.0

2.0.0 keeps Due Credit to one job: getting a note out of your vault as a Word
file, a PDF or Markdown, with real citations. What it no longer does comes
first.

**Changes that need you to do something:**

- **Install pandoc.** The built-in pandoc, which Due Credit downloaded when
  you had none, is gone. Install pandoc from
  [pandoc.org](https://pandoc.org/installing.html). On a computer where you
  can't install programs, download pandoc's zip file, unpack it, and set the
  full path to `pandoc` under **Pandoc**. Without one, an export says so. The
  built-in pandoc you downloaded before stays in your cache folder until you
  delete it: `~/.cache/obsidian-citation-core` on Linux,
  `~/Library/Caches/obsidian-citation-core` on macOS and
  `obsidian-citation-core\Cache` in `%LOCALAPPDATA%` on Windows. In the Open
  may still use it.
- **The LaTeX export is gone,** with **Export to LaTeX** and its command. A
  hotkey you gave it does nothing now. `--natbib` and `--biblatex` left in
  **Pandoc arguments** are ignored. For a `.tex` file, run Due Credit's
  citation filter with pandoc yourself, with `--natbib -o chapter.tex`, as
  [Using the filter on its own](docs/citations.md#using-the-filter-on-its-own)
  shows.
- **The Output folder setting is gone.** The save dialog opens where your last
  export went, or in your Documents folder.
- **The Papers folder setting is gone.** A paper note now needs the
  **Citation key property**, `citekey` by default, or a name that is its key.
  Without either, a link to it exports as its words. The property is also
  what keeps the warning before an export: when Better BibTeX changes a key,
  only a link to a note with the property is listed. A link to a note named
  for its key but without the property then exports as its words, and
  nothing warns you. Paper Trail writes the property for you.
- **Embedded notes now go into the export.** Before, an embedded note was
  left out. A chapter that embeds notes you wrote for yourself now sends
  them along, so check what your notes embed before you export. To keep an
  embed out, put it in a comment: `%%![[Notes to self]]%%`. `![[Method]]`
  brings the whole note, `![[Method#Sampling]]` that heading and its
  section, and `![[Method#^abc123]]` the paragraph or list item with that
  block ID, as Obsidian shows them. A whole note comes without its H1 on the
  first line, which is its title, so a chapter fits under your own heading
  for it. Citations in the embedded text are checked and cited like your
  own, and its properties and comments stay behind. Its links lead where
  they lead from the embedded note, so relative paths work too.

**New:**

- Type `@` to cite. In a sentence, `@` opens a list of the papers in your
  bibliography, and `@marsh` narrows it to those that match by author,
  title or key. Enter writes the same link as **Insert citation**. If you
  write `@` for other things, turn **Cite with @** off. Escape, a space, or a search with no
  match keeps what you typed. An `@` inside a word, like an email address,
  after `[` as in pandoc's `[@key]`, after `(`, in a link or in code
  opens nothing. Type `-@` instead for a citation without the author, as
  in "Marsh -@marsh", which writes `[[marsh2024|-marsh2024]]`. For a page,
  type it after a `#`: `@marsh#12` writes `[[marsh2024|marsh2024, p. 12]]`.
  A page with a space in it, like "ch. 3", needs **Add page to citation**
  after the link is in.
- A note can have a citation style and Word template of its own: a `csl`
  property, like `csl: ieee`, and a `reference-doc` property with a
  template's path. They count for that note's export only. If your notes
  already have a `csl` property from Zettlr, they now export in that style.
- **Citation style** is a list of the styles Zotero has installed, by the
  names Zotero shows, like "American Psychological Association 7th
  edition". Before, you typed a style's file name or path. A style you set
  that way stays in the list. To use a `.csl` file Zotero doesn't have,
  give a note a `csl` property with its path.
- The check before an export is pandoc's own. Pandoc runs once with Due
  Credit's filter and says which links would come out as plain text, so the
  list always agrees with the export. A `--bibliography` under **Pandoc
  arguments** counts now, where before its papers could be listed as lost.
- Fewer false alarms before an export. A link to a note you haven't written
  yet, like `[[Situated knowledge]]`, is no longer listed as a lost citation,
  since no key has a space. A missing key comes with the one it most likely
  became, as "did you mean marsh2024a?".
- A **Bibliography** that isn't a `.bib` file, like a CSL JSON export, stops
  the export with a message, and the settings tab says so too. Before, its
  links exported as plain text without a word.
- A PDF without TeX. When xelatex isn't installed and
  [typst](https://typst.app/open-source/) is, Due Credit makes the PDF with
  typst, in Open Sans on A4. `--pdf-engine=typst` under **Pandoc arguments**
  works too: before, Due Credit's LaTeX lines went along and broke it. An
  engine of yours is the only one passed on.
- When a PDF export fails because a LaTeX package or a font isn't
  installed, or the PDF engine isn't, the message says that first, and what
  to install. Pandoc's own words follow.
- A pandoc-crossref label, like `@fig:sales`, reaches
  `--filter pandoc-crossref` under **Pandoc arguments**, which numbers it.
  Before, it came out as the words `@fig:sales`.
- The FAQ says what you get in Word: citations as ordinary text, which you
  change in the note and export again, since Zotero's Word fields would need
  Zotero running.
- **Pandoc** says under it which pandoc and PDF engine Due Credit found, like
  "Found pandoc 3.13 at /usr/bin/pandoc. A PDF goes through xelatex.", or
  what's wrong. **Bibliography** says how many works it found in the file.
  The settings are in a new order: pandoc, then citations, then the options
  for exports. On a Mac, pandoc, xelatex and typst are found where their
  installers put them, which an app started from the Dock doesn't see.
- A `--bibliography` under **Pandoc arguments** is checked as the setting's
  is: one that isn't a `.bib` stops the export with a message, and with one
  given, the check before an export lists lost citations even when
  **Bibliography** is empty.
- Pandoc 3.0 and 3.1 are refused with a message: the check before an export
  needs what pandoc 3.1.1 added. An older pandoc from 3.1.1 on is warned about
  on every export and under **Pandoc** in the settings, where it was once a
  session.
- After `@`, a whole key comes first in the list, then keys that start with
  it, so `@marsh2024` and Enter cite marsh2024, not marsh2024a. Enter on a
  bare `@marsh2024` meant as pandoc's own in-text citation turns it into a
  link too; Escape keeps it as written.
- A path under **Citation style** is found from your vault, as a note's `csl`
  property is: `Styles/journal.csl` didn't work there before. A style given
  as a web address says plainly that Due Credit doesn't download anything.
- On Windows, `~\` is your home folder too, in the settings and under
  **Pandoc arguments**, and the settings show a Windows path as an example
  next to `~`.
- Due Credit reads the keys in your bibliography itself and hands them to
  its filter. On Windows, a bibliography under a user folder with a letter
  like ö in its name could go unread, and every citation came out as plain
  text. `-M bibliography=~/lab.bib` under **Pandoc arguments** did the same.
  A bibliography there that isn't where it says stops the export with a
  message.
- A paper linked in the `abstract`, `subtitle` or another property that
  goes into the file, like `abstract: Builds on [[Marsh (2024)]]`, is cited.
  Before, it came out as words.
- An image by reference of a note, `![x][r]` with `[r]: Notes.md`, is left
  out, as `![](Notes.md)` is. Pandoc packed the whole note into a Word
  file, with its properties and comments. A note that starts with an
  invisible byte order mark, which some Windows editors write, keeps its
  properties out too.
- **Toggle author in citation** works on a citation key with a slash, like
  `jones/2019`.
- A pandoc path pasted with quotes around it, as Windows' "Copy as path"
  writes it, works under **Pandoc**.
- An option's value under **Pandoc arguments** is read as pandoc reads it:
  `--pdf-engine-opt -shell-escape` was refused as if it were `-h`. An empty
  argument, `""`, is refused with a message, where pandoc stopped with an
  error about a file with no name.

## 1.9.1

- A `%%comment%%` stays out of an export in more kinds of note. A line
  of ```` ``` ```` indented four spaces opened a code block that ran to the
  end of the note, so every comment after it was kept. Code blocks are now
  found the way Obsidian and CommonMark find them, in quotes and lists too.
- A note with a very long line of list markers, or a very deep list, no
  longer holds up an export for seconds or minutes.
- The README and SECURITY.md said the built-in pandoc can't see anything on
  your disk outside the folders Due Credit gives it. Node, which runs it
  inside Obsidian, doesn't guarantee that, so they now say what Due Credit
  gives it and that Node doesn't enforce the limit.

## 1.9.0

- Due Credit asks an installed pandoc its version before it runs it. Pandoc
  3.0 to 3.6.3 turns some citations into plain text without saying so,
  such as a key with a colon or a link to a heading, and Ubuntu 24.04 and
  Debian 13 install a pandoc in that range. Due Credit now says so once a
  session, and still exports. A pandoc older than 3.0 can't read a note at
  all, and the message now says which version is needed.
- A backslash before a space goes to pandoc as you wrote it again, as before
  1.8.1, and pandoc reads it as a space that doesn't break. 1.8.1 kept it as
  a backslash, but that also doubled backslashes in a link's words, in
  indented code and in raw HTML. Write `\\` for a backslash before a space.
- A Markdown link to a note without `.md`, `[Smith](smith-2017)`, is a
  citation or a link to that note, as Obsidian reads it, and so is one with a
  title or with brackets in its words. A link after an escaped backslash is
  read too, and one in a table row without a leading `|` no longer splits its
  cell.
- Math is found as pandoc finds it. A link next to a price, like `\$5`, is
  read, and math no longer runs past a blank line.
- The check before an export reads your bibliography's keys exactly as the
  export does, so it no longer misses or adds the odd citation. A
  bibliography given in **Pandoc arguments** as `-M bibliography=…` is left
  out of the check when **Bibliography** is set, since pandoc ignores it then.

## 1.8.1

- A Markdown link is read as a link to a note only when it points at one, a
  `.md` file. 1.8.0 also listed links to web pages, folders and PDFs before an
  export as citations about to be lost. A Markdown link in a table no longer
  splits its cell, a path with parentheses is read whole, and an image inside a
  link, a footnote and math are left alone.
- A backslash before a space exports as written, so a quote ending in
  `C:\temp\` keeps its last backslash.
- The check before an export reads every bibliography again, a CSL JSON one
  included: a key that's only in one of those is listed, since it won't cite.
  1.8.0 skipped the check when one was there. It also reads a `]` in a link's
  words, and a bibliography given as `-M bibliography=…`.
- The temporary folders an export uses are called `obsidian-citation-core-…`.

## 1.8.0

- A backslash in a note exports as it shows in Obsidian, so a Windows path or
  code in a quote comes out whole. Pandoc read `\word` as a LaTeX command and
  left it out. LaTeX you wrote for a PDF, like `\newpage`, now shows as text:
  write it as `` `\newpage`{=latex} `` instead.
- A citation key with a slash in it, like `[[jones/2019]]`, exports as a
  citation. It used to come out as plain text without a warning.
- A bibliography entry with its key on the line after the brace is read. Since
  1.7.0, citing it in a sentence came out as plain text.
- A `--bibliography` under **Pandoc arguments** works next to the
  **Bibliography** setting, and the check before an export reads both. With
  two, every citation came out as plain text.
- A Markdown link to a note, like `[Smith](smith-2017.md)`, which Obsidian
  writes with "Use [[Wikilinks]]" turned off, works like a wikilink: a link to
  a paper note is a citation, and the check lists one that won't be.
- In a Markdown export, an image's caption stays on the line under it, as you
  wrote it. 1.7.0 put a blank line between them.
- The tagline says Due Credit exports Markdown too, and the warning under
  **Citation style** says "citation style", as the message does.

## 1.7.0

- An embed with alt text and a width, like `![[figure.png|A chart|300]]`,
  is exported 300 pixels wide with "A chart" as its alt text. Before, the
  width was lost and became part of the alt text.
- In a Markdown export, an image's caption stays the line in italics under
  it, as you wrote it. With an older pandoc installed, the caption used to be
  left out.
- A citation key with a colon in it, like `[[smith:2017]]`, exports as a
  citation. It used to come out as plain text, and the check before an export
  didn't say so.
- A word after an `@` in a sentence, like a handle in a passage you quoted,
  stays as you wrote it when your bibliography has no entry by that name. It
  used to export as "(jack?)". In brackets, `[@key]` is still a citation.
- **Pandoc arguments** turns down an option however it's written, run together
  like `-sd x.yaml` or shortened like `--extr=media`. Either could write a file
  into your vault.
- The settings say when there are no notes in your **Papers folder**, and when
  no note has your **Citation key property**.
- When a link to a paper note won't cite, the list before an export also says
  that a note without a citation key property only cites when it's named for
  its key.
- When a citation style isn't found, the message says you can use the path to
  the `.csl` file, for a Zotero that keeps its data somewhere else.
- Saving an export inside your vault is turned down before you're asked
  whether to replace a file there.

## 1.6.0

- An image with a line in italics right under it, like `*Sales by month.*`,
  is exported as a figure with that line as its caption. That's how a caption
  looks in Obsidian.
- An image on its own no longer gets its alt text as a caption in the export.
  Obsidian never shows alt text, and it's meant for readers who can't see the
  image. If you want the caption back, put it in italics on the line under the
  image.

## 1.5.3

- Markdown images of files in your vault, like `![A chart](figure.png)`, are
  exported wherever the file is, as `![[figure.png]]` always was. An image
  whose path didn't start at the note's folder or the vault used to be left
  out.

## 1.5.2

- Plainer, friendlier wording in the README, the FAQ, the settings and the
  messages. Messages that point to the settings now say Settings → Due Credit.
- The dialog that lists links missing from your bibliography reads right when
  there's only one.
- When you add a page to a citation, the button now says Add page.
- The README introduces In the Open, which publishes a note to your website
  and reads citations the same way.

## 1.5.1

- The settings say a `--filter` in **Pandoc arguments** needs pandoc
  installed: the built-in pandoc runs no other program.

## 1.5.0

- Export without pandoc installed: Due Credit offers to download pandoc's own
  built-in version the first time, 17 MB, once, and runs it inside Obsidian,
  for Word, Markdown and LaTeX. A PDF still needs pandoc and xelatex
  installed, and an installed pandoc still comes first. Tested with pandoc
  3.13, up from 3.7, whose reference lists differ slightly: a journal article
  without a journal now has its title in italics.

## 1.4.0

- **Insert citation** picks a paper from your bibliography and writes a link to
  it at the cursor, to the paper's note when it has one. Press Tab in the
  picker to add a page. It moved here from Paper Trail, and reads your `.bib`
  rather than Zotero, so whatever you can pick, Due Credit can cite.
- **Add page to citation** adds a page to the citation at the cursor, or just
  before it, where Obsidian's own `[[` leaves it.
- **Toggle author in citation** leaves the author out of the citation at the
  cursor, for a sentence that names them already: "Marsh [[marsh2024]] argues"
  comes out as "Marsh (2024) argues". Run it again to name them again.

## 1.3.1

- The README and the security policy explain the two warnings in the plugin directory's health report: Due Credit runs pandoc, and reads your bibliography and citation style outside the vault.
- The description now says the export goes through pandoc: "Export a note to Word, PDF or LaTeX through pandoc, with its links turned into real citations."
- How releases are built, and how to check the file you installed, is now under "Network and file disclosure" in the README.

## 1.3.0

- Friendlier wording in the export commands, notices and the settings tab.
- A clearer plugin description: "Export a note to Word, PDF or LaTeX, with its links turned into real citations."
- Removed the funding link from the manifest.
- The README has been restructured and now has screenshots, including one of the export next to its note, and there's a new FAQ.
- Added issue forms and a security policy.

## 1.2.0

- **PDFs on A4.** A PDF export is now set on A4 paper instead of US Letter,
  pandoc's default. For Letter, add `-V papersize=letter` to
  **Pandoc arguments**. Word exports are unchanged: they take their page size
  from Word or from your Word template.
- **Export from a note's menu.** Each Export command is also in a note's menu,
  in the file explorer or on its tab, so you can export a note without opening
  it.

## 1.1.0

### Added

- Note styles cite in footnotes. Under a style that cites in footnotes, such as chicago-notes-bibliography or mhra-notes, each citation becomes a footnote placed after the punctuation that follows it.
- A citation inside one of your own footnotes reads as part of its sentence (“see Marsh, The Quiet Archive, 12”) instead of getting a footnote of its own.
- A citation right next to one of your footnotes shares that footnote. For example, A claim [[marsh2024]].[^1] gives one note, not two marks side by side.
- “Bibliography” heading under note styles. The reference list is headed Bibliography under those styles and References otherwise. reference-section-title in frontmatter still overrides it.
- biblatex for LaTeX. Adding --biblatex to Pandoc arguments makes the LaTeX export use biblatex commands (\autocite) instead of natbib’s. The other formats ignore the flag, since they render citations with citeproc.
- PDFs are set in Open Sans, which is bundled with the plugin. Any mainfont you set in Pandoc arguments (-V or -M) replaces it.
- PDF typesetting: text is left-aligned (no justification or hyphenation) and uses a single space after full stops and colons.

### Fixed

- Footnotes are read the way Obsidian reads them. These all used to come out differently from what Obsidian shows:
  - a definition right after a line of text
  - labels with spaces
  - labels that differ only in case ([^X] and [^x])
  - a label defined twice, where the first definition now wins
- PDF footnotes are left-aligned like the body text. LaTeX used to reset them to justified.

### Docs

- The README explains how footnote citations work, and what leaving the author out ([[key|-key, p. 12]]) does under a note style: the author is also dropped from the footnote. If you switch a draft from an author-date style to a note style, check those citations again.
- The README gives Open Sans’s license (SIL OFL 1.1, in fonts/OFL.txt).

### Other

- main.js is now about 600 KB larger because the four Open Sans files are bundled into it.

## 1.0.0

# Due Credit 1.0.0

The first release. Due Credit exports the note you have open to Word, PDF, Markdown or LaTeX through pandoc, and turns your `[[citekey]]` links into real citations with a reference list, in the style you choose.

In the vault a citation is a link: it opens the paper, previews on hover and puts every use of a source in its backlinks. Outside the vault it is a dead link to a file on your laptop. Due Credit makes it a citation again.

### Citations

- `[[marsh2024]]` becomes (Marsh 2024), and a link to a note of your own becomes its words rather than a dead link.
- Pages, prefixes and suffixes in the label: `[[marsh2024|see marsh2024, p. 12]]` is (see Marsh 2024, 12), and `[[marsh2024|-marsh2024, p. 12]]` leaves the author out.
- Citations next to each other share brackets: (Marsh 2024, 12; Okafor 2019).
- A paper note named for its title cites the key in its `citekey` property, and keeps citing the paper after Better BibTeX changes the key.
- `[[@key]]`, a page after `#`, and pandoc's own `[@key]` and `@key` work too.
- Before exporting, it lists every link about to come out as a name instead of a citation: usually a key Better BibTeX changed, or a paper newer than its last auto-export.
- LaTeX keeps `\cite` commands for a journal's own class.

It reads every citation form [Paper Trail](https://github.com/jorritvanderheide/obsidian-paper-trail) writes, and any other `[[key]]`.

### What stays in the vault

- `%%comments%%` and `<!-- comments -->` never leave.
- Only the properties pandoc makes something of go along (`author`, `date`, `lang`, `abstract`, `keywords`, `subtitle`). Word would otherwise keep every property inside the file, tags and all.
- The bibliography's path on your disk stays out of the Word file.
- Nothing is written in the vault: an export can't be saved there, so a Markdown export can't replace its own note.

### Obsidian's syntax, as Obsidian shows it

The title from the first H1, headings, images at their width, callouts, highlights, line breaks, tags, block IDs, tables and lists right under a line of text. Embedded notes, PDFs and canvases, and Dataview, Tasks, search and Bases blocks, are left out.

### Settings

Where pandoc is, a Word template for your university's or journal's styles, the bibliography (inside the vault or out), the papers folder, the citation key property, the citation style (any style Zotero has installed, or a `.csl` file), and **Pandoc arguments** of your own, such as `--toc`, `--number-sections` or `--filter pandoc-crossref`.

### Requirements

- Obsidian 1.13 or later, on desktop.
- [Pandoc](https://pandoc.org), tested with 3.7.
- For PDF, xelatex, which comes with any TeX distribution.
- For citations, a `.bib` file kept current by [Better BibTeX](https://retorque.re/zotero-better-bibtex/)'s auto-export.

### Installation

Download `main.js` and `manifest.json` below into `.obsidian/plugins/due-credit/` in your vault, then enable **Due Credit** under Settings → Community plugins. The commands have no hotkeys, so pick your own.

### Known limits

- Tested on Linux. Windows and macOS are supported but not yet tried; reports are welcome.
- An indented code block (four spaces) is read as text, so a tag or comment inside one is treated as it would be in text.
