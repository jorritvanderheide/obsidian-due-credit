# Architecture

Due Credit turns a note into pandoc's input, runs pandoc, and writes the file
you chose. It also writes citations, at the cursor, from the bibliography. It
writes nothing else in the vault and talks to nothing but the pandoc you
installed.

## Layers

The rules every plugin shares are in
[obsidian-citation-core](https://codeberg.org/BW20/obsidian-citation-core), a
library Due Credit shares with its sibling plugins and bundles into `main.js`:
how a note is read, what cites and the check, running pandoc, and writing a
citation. What only Due Credit decides is in its own `src/core/`, pure and
tested: its settings, what an export uses, its formats and their arguments,
and your Pandoc arguments. The rest wires the two to Obsidian.

| Path | What it holds |
| --- | --- |
| `src/core/settings.ts` | The settings shape, defaults and loading, and where the save dialog opens. Pure, with a test named after it. |
| `src/core/inputs.ts` | What an export uses (`exportInputs`): the bibliography, the note's or the settings' style and Word template, your Pandoc arguments and the PDF engine, or what's wrong. What showing citations as they read uses (`citationInputs`), and whether a problem is worth a notice. `bibliographyProblem` is the one check of the bibliography the export and Insert citation share. `lostBibliography` is what the dialog about lost citations calls the bibliography, or null without one, when it asks about none. Pure, with a test named after it. |
| `src/core/formats.ts` | The three formats (`FORMATS`), the metadata a document gets (`documentMetadata`, only the properties in `DOCUMENT_KEYS`), the Markdown export's template (`MARKDOWN_TEMPLATE`, which `withFiles` writes as one of Due Credit's own files), and pandoc's arguments for each format (`pandocArgs`): the core's reading of a note (`readingArgs`), then the format, your arguments and citeproc (`citingArgs`). A PDF gets xelatex or typst, Open Sans, A4 and left-aligned text, and an engine or font of yours wins. Pure, with a test named after it; its last tests make a Word file and PDFs through a real pandoc. |
| `src/core/works.ts` | How the picker and the `@` suggestions name a work (`byline`, "Marsh et al. 2024"), and the order an `@` search offers works in (`orderWorks`): a whole key first, then keys that start with it, then the best matches. Pure, with a test named after it. |
| `src/core/citation-text.ts` | Citations shown as they read, to and from pandoc: the links in a note that could cite (`noteLinks`), the document pandoc makes their words from (`citationsDocument`), reading its answer back (`shownCitations`), what it gets to read with (`citationMetadata`), and what a citation shows while pandoc catches up (`shownNow`). Pure, with a test named after it. |
| `src/core/footnotes.ts` | The footnote numbers an export gives a note under a footnote style (`footnoteNumbers`, `footnotesFor`), for its citations and your own footnotes, and the numbers in Obsidian's list of footnotes (`listNumbers`). Pure, with a test named after it. |
| `src/core/drawing.ts` | How a citation looks (`look`), and what goes where: in Live Preview (`livePlan`, `throughEdit`), source mode (`sourcePlan`) and Reading view (`readingPlan`, `listPlan`). Pure, with a test named after it. |
| `src/core/tables.ts` | Where a note's tables and their cells are (`tableRanges`, `tableCell`, `findCell`), the lines of a block Live Preview draws whole (`blockLines`), and the footnote numbers and cursor a table cell's editor draws with (`cellNumbers`, `cursorShown`). Pure, with a test named after it. |
| `src/core/render-state.ts` | Which answer pandoc gave counts, and when to ask it again (`CitationRuns`): each note's answers, kept on screen while out of date, the runs under way and the newest, and what a change to a note's properties, the bibliography, a rename or a deletion puts out of date. Pure, with a test named after it. |
| `src/core/arguments.ts` | Your Pandoc arguments: read from the setting (`splitArgs`), kept from changing what Due Credit decides (`refused`), without the LaTeX citation commands 1.x used (`withoutCitationCommands`), and a word pandoc would read in place of the note (`inputFiles`). Pure, with a test named after it; one test runs pandoc for its list of options. |
| `src/commands/export.ts` | The export: checks the settings and the note's own style and template, finds pandoc and the PDF engine, prepares the note, has pandoc check its citations, asks where to save, runs pandoc, reports back. |
| `src/commands/cite.ts` | Insert citation, Add page to citation and Toggle author in citation: the bibliography's works, read again only when the file changed, and the paper's note to link to. Also the works and the link for the `@` suggestions. |
| `src/commands/render-citations.ts` | Pandoc run on a note's links the way an export runs it, for Show citations as they read, with the timers that wait for typing to stop, the notices, and telling the editors and Reading view to draw again. `CitationRuns` decides what counts. |
| `src/ui/` | The confirmation dialog, the settings tab, the citation picker (`citation-picker.ts`), the suggestions after `@` (`citation-suggest.ts`), citations shown as they read in Live Preview and Reading view (`shown-citations.ts`) and the page question (`prompt.ts`). |
| `src/context.ts` | What a command gets from the plugin: the app, the settings and a way to save them, and nothing else. |
| `src/main.ts` | Registers the commands, the `@` suggestions, the file menu items, and the editor extension and Reading view processor for citations shown as they read, with the vault events they need. The editor extension listens itself for the vault's links to resolve, to show which citations have no note. |
| `src/modules.d.ts` | What esbuild bundles from the core, and the part of Electron used here. |
| `styles.css` | The grey empty brackets for a citation your style prints nothing for, and the raised grey look of a citation that's a footnote in source mode. |

### The core

These paths are in the core's repository, not this one.

| In the core | What it decides |
| --- | --- |
| `src/core/prepare.ts` | Every step from a note to pandoc's input, in order, with what each link is in the vault and each paper note's key. See [Pipeline](https://codeberg.org/BW20/obsidian-citation-core/src/branch/main/docs/pipeline.md). |
| `src/core/code.ts` | What in a note is code or math, which every rewrite leaves alone (`segments`). |
| `src/core/strip.ts` | What a note loses: its properties, comments, plugins' blocks, tags and block IDs. |
| `src/core/structure.ts` | Footnotes written the way pandoc reads them, and the leading H1 as the title. |
| `src/core/embeds.ts` | Embedded notes put in as Obsidian shows them, and images by the path pandoc needs. |
| `src/core/links.ts` | Markdown links made wikilinks, links to posts, and reading a note's wikilinks. |
| `src/core/unshown.ts` | What a post shows otherwise than Obsidian does, for In the Open. |
| `src/core/citations.ts` | Reading the filter's report and sorting the citations about to be lost, the key a missing one most likely was, and what the dialog before an export says about them (`lostDialog`). |
| `src/core/bibliography.ts` | A `.bib`'s works as the picker shows them: key, names, year and title. |
| `src/core/status.ts` | What a settings tab says under a setting about what it found: pandoc and its version (`pandocStatus`), how many works the bibliography holds or what's wrong with it (`bibliographyStatus`), a citation style that isn't there (`styleStatus`), and whether any note has the key property (`keyPropertyStatus`). The PDF engine and a style given as a web address are Due Credit's own, in its settings tab. |
| `src/core/writing.ts` | Writing a citation, and a page into one, with the locator words held to the filter's, and finding an `@` being typed. |
| `src/core/document.ts` | The document's metadata, how every run reads a note and the check's arguments (`readingArgs`, `citingArgs`, `checkArgs`), and what pandoc's error output means. |
| `src/core/paths.ts` | Settings paths, `~`, where a citation style is, whether a file is a `.bib`, what to say when a file isn't there, and whether a path is inside the vault. |
| `src/core/installed.ts` | Which pandoc runs (`pandocExecutable`), which versions work, and finding a program on the PATH. |
| `src/core/menu-groups.ts` | Where the plugin's items go on a note's right-click menu, and the order of the groups that Loose Ends, Paper Trail, Due Credit, Take the Floor and In the Open add to it. The same file in all five. |
| `src/pandoc.ts` | Running pandoc, the check before a run (`runCheck`), and writing its files to a temporary folder. |
| `src/styles.ts` | The citation styles Zotero has installed, by title. |
| `src/vault.ts` | What a run reads from Obsidian before pandoc: the note from an editor it's open in (`noteText`), the line breaks setting from `app.json` (`hardLineBreaks`), where images are (`resourcePath`), and every key in the bibliographies (`bibliographyKeys`). Also the vault as the core asks it (`obsidianVault`). |
| `pandoc/` | The Lua filters. |
| `fonts/` | Open Sans, for PDF. |

**Every decision is pure and tested.** One every plugin shares is in the
core, and one only Due Credit makes is in its own `src/core/`. `commands/` and
`ui/` wire them to Obsidian and decide nothing.

## An export, from start to finish

1. **Check the settings.** The bibliography has to be a `.bib` that exists, and
   the Word template and citation style have to exist, the note's own from its
   `reference-doc` and `csl` properties first. Your pandoc arguments can't
   include a refused one. A PDF needs xelatex or typst on the PATH. Then
   pandoc is found and asked its version (the core's `pandocFor`), and asked
   whether it would read a word of your arguments as a file (`--dump-args`).
   Each failure is a sentence saying what to do.
2. **Read the note**, from an editor it's open in, in any pane (the core's
   `noteText`), because the file can be a moment behind what you just typed.
3. **Prepare it** with `prepare`: the note as pandoc's markdown, its metadata,
   each paper note's key, and what each link is in the vault.
4. **Check the citations.** Pandoc runs on the prepared note with only the
   reading arguments, your arguments and the filter (`checkArgs`). The filter
   reports the links it turned into words and the keys it read, and
   `lostCitations` sorts them. If any are about to be lost, a dialog lists
   them, with "did you mean" from `nearKey`, and you can export anyway.
5. **Ask where to save**, with Electron's save dialog (through `remote`, as
   Obsidian's own PDF export does), and refuse a path inside the vault, by real
   path, so a symlink can't get around it.
6. **Run pandoc** from a temporary folder holding the filters, the Markdown
   template, the font, the metadata and the paper notes' keys. The folder is
   removed afterwards.
7. **Report** where the file went, with Open and Show in folder, and pandoc's
   warnings if there were any.

## How pandoc is run

The note goes in on stdin, and its metadata in a file of its own. Pandoc reads
a block between `---` lines as metadata wherever it is, and in a note that is
text Obsidian shows.

Filters and citeproc run in the order they are given:

```mermaid
flowchart LR
    A[obsidian.lua<br/>callouts, highlights] --> B[wikilink-citations.lua<br/>links to citations]
    B --> C[your own filters<br/>from Pandoc arguments]
    C --> D[--citeproc]
    D --> E[after-citeproc.lua<br/>clear paths, footnotes]
```

- `obsidian.lua` handles Obsidian syntax that needs pandoc's reading of the note
  and has nothing to do with citations.
- `wikilink-citations.lua` has to run before citeproc, which can only cite what
  it has already made. It's the only place that decides what cites. A link to
  a paper note under another name cites the key the note has, which the
  plugin gives it in a file (`citation-keys`).
- Your own arguments come after Due Credit's, so an option of yours wins over
  its default, and before citeproc, so a filter like pandoc-crossref runs where
  it has to.
- `after-citeproc.lua` clears the bibliography's and style's paths, which the
  Word writer would otherwise keep as properties, user name and all. Under a
  footnote style it also finishes footnotes. See
  [Citations](citations.md#footnote-styles).

## Bundled files

A plugin ships as one `main.js`, and pandoc takes filters, templates and fonts
as paths. So esbuild bundles the core's `.lua` files as text and its `.ttf`
files as bytes (the `loader` in `esbuild.config.mjs`), and `withFiles` in the
core's `src/pandoc.ts` writes them to a fresh temporary folder for each
export.

Open Sans is bundled because few machines have it, and xelatex stops at a font
it can't find. A `mainfont` of your own replaces it.

## A rule that is written twice

**Whether a style uses footnotes:** `noteStyle` in `core/document.ts`, and
`note_style` in `after-citeproc.lua`. Both are in the core. Change one side and
the other follows. What is a citation is written once, in the filter.

**How an export numbers footnotes:** under a footnote style, which citations
the filter puts together and which footnotes `after-citeproc.lua` joins are
read again by `footnoteNumbers` in `src/core/footnotes.ts`, to show the
export's numbers in the note. Only what the note shows depends on it, never
an export. The tests in `tests/footnotes.test.ts` hold what a real export
gave. Change the filter's grouping or `after-citeproc.lua`'s joining, and
`footnoteNumbers` follows.
