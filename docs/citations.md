# Citations

Everything about how a link becomes a citation, including the cases the README
leaves out. The rules are in `pandoc/wikilink-citations.lua`, and nowhere
else, in [obsidian-citation-core](https://codeberg.org/BW20/obsidian-citation-core),
the core Due Credit shares with its sibling plugins.

## What becomes a citation

A wikilink becomes a citation when a bibliography has an entry by that key, in
a `.bib` or `.bibtex` file. The filter reads keys from no other kind. The
**Bibliography** setting names one `.bib`, and a `--bibliography` under
**Pandoc arguments** adds another. Anything else exports as its words: a link to
a note of your own reads as the text Obsidian shows, never as a dead link.

Every form below is read. Due Credit writes three of them, `[[key]]`, a
page in the label and a `-` against the key, through **Insert citation**,
**Add page to citation** and **Toggle author in citation**; the rest are other
people's habits, and are read just the same.

| Written | Exported |
| --- | --- |
| `[[marsh2024]]` | (Marsh 2024) |
| `[[@marsh2024]]` | (Marsh 2024) |
| `[[marsh2024\|marsh2024, p. 12]]` | (Marsh 2024, 12) |
| `[[marsh2024\|see marsh2024, p. 12, emphasis added]]` | (see Marsh 2024, 12, emphasis added) |
| `[[marsh2024\|-marsh2024, p. 12]]` | (2024, 12) |
| `[[marsh2024\|Marsh, p. 12]]` | (Marsh 2024, 12) |
| `[[marsh2024\|marsh2024, p. 12]]; [[okafor2019]]` | (Marsh 2024, 12; Okafor 2019) |
| `[[marsh2024#p. 12]]` | (Marsh 2024, 12) |
| `[@marsh2024, p. 12]` | (Marsh 2024, 12) |
| `[[smith:2017]]` | (Smith 2017) |
| `[[jones/2019]]` | (Jones 2019) |
| `[Smith](smith-2017.md)`, to a paper note | (Smith 2017) |
| `[[My idea\|this idea]]` | this idea |
| `[[My idea#Section]]` | My idea |

A wikilink is never a web address, even with a colon in it: Better BibTeX
allows one in a key, and a note's name can't have one. A key can have a slash
too, which a link reads as a folder, so the whole link is tried as a key before
the part after its last slash. A markdown link with a scheme,
`[the page](https://…)` or `[the item](zotero://…)`, stays a link.

A Markdown link to a note, which Obsidian writes with "Use [[Wikilinks]]" off,
is read as the wikilink it means: `[Smith](smith-2017.md)` is
`[[smith-2017|Smith]]` (`wikilinked` in the core's `core/links.ts`), so
everything below holds for it too. So is a link without `.md`,
`[Smith](smith-2017)`, which Obsidian reads as a link to a note as well, and
one with a title, `[Smith](smith-2017.md "Smith")`, whose title is dropped. A
link to a file with another extension, such as a PDF, or to a folder stays a
link.

### An `@` in a sentence

Pandoc reads `@marsh2024` in a sentence as an in-text citation, "Marsh (2024)",
and `@marsh2024 [p. 12]` as one with a page. When the bibliography has no entry
by that key, as with a handle like `@jack` in your prose or in a passage you
quoted, it stays as written. In brackets, `[@typo]` was meant as a citation, and
pandoc prints "(typo?)" for it. That needs every bibliography to be a `.bib`.
With one of another kind under **Pandoc arguments**, the filter can't tell
which keys there are, and leaves it to pandoc.

### The label

- **A label that repeats the key** is read the way pandoc reads
  `[see @key, p. 12]`: what comes before the key is a prefix, and what comes
  after it is the locator and anything else. An `@` against the key is
  optional.
- **A `-` against the key** leaves the author out, as in `[-@key, p. 12]`, for a
  sentence that names them already.
- **Any other label** is what Obsidian shows, apart from a page after its first
  comma: `[[a|Marsh, p. 4]]` cites page 4. This is how **Add page to
  citation** adds a page to a label someone wrote.
- **Neighbouring citations**, separated by at most a `;`, share brackets.

A leading `@` in a link's name, as the Citations plugin names notes, isn't part
of the key.

### A page after `#`

`[[key#p. 12]]` cites page 12 when what follows `#` starts with a number, `§`,
or a locator word such as `p.`, `pp.`, `ch.`, `sec.` or `fig.`. Otherwise it's
a heading, and `[[marsh2024#Claim]]` is the paper. Due Credit doesn't write
this form, because Obsidian takes it for a heading the paper's note doesn't
have, and its hover preview says so.

### Paper notes under any name

A link to a note whose **Citation key property** (`citekey` by default) holds a
key cites that key, whatever the note is called. `prepare` reads each linked
note's property in the vault, and the filter gets them in a file
(`citation-keys`), so it cites the note's key. A label may spell out the key or
the note's name, `[[Marsh (2024)|see Marsh (2024), p. 4]]`, and is read around
either. Without that file, as by hand, the filter knows only a link's name.

## Footnote styles

A style whose CSL `class` is `note`, such as `chicago-notes-bibliography` or
`mhra-notes`, makes each citation a footnote, after the punctuation that
follows it. The reference list is then headed Bibliography rather than
References.

- **A citation in a footnote of your own** is part of its sentence, "see
  Marsh, *The Quiet Archive*, 12", the way Zotero writes it.
  `after-citeproc.lua` takes off the parentheses citeproc puts around it.
- **A citation next to a footnote of yours** shares it, citation first when it
  comes first: `A claim [[marsh2024]].[^1]` has one footnote, not two marks
  side by side.
- **Leaving the author out** leaves them out of the footnote too, since the
  sentence names them: `As Marsh [[marsh2024|-marsh2024, p. 12]] argues` gets a
  footnote that starts at the title, "*The Quiet Archive* (…), 12", and so does
  `As @marsh2024 [p. 12] argues`. That is pandoc's reading, and no one way of
  writing suits both kinds of style. For a footnote that names the author, drop
  the `-`. A draft written for an author-date style keeps its `-` when you
  switch it to a footnote style, so read those citations again.

Whether a style cites in footnotes is read twice: by `noteStyle` in
the core's `core/document.ts`, and by `note_style` in `after-citeproc.lua`. Change one and
the other follows.

## The check before an export

Before the export, pandoc runs once on the prepared note with only the
reading arguments, your Pandoc arguments and the filter (`checkArgs` in the
core's `core/document.ts`). The filter reports every wikilink it turned into
words, and every key it read. `lostCitations` in `core/citations.ts` sorts
the links by what each one is in the vault:

- **A link to a paper note whose key the bibliography doesn't have.** A paper
  note is one with the citation key property. The key is almost always one
  Better BibTeX changed, or the paper is newer than its last auto-export.
- **A link to no note at all, whose name isn't a key either.** Insert citation
  links a paper that has no note by its key, so a paper cited before its
  auto-export ran lands here. A note not written yet does too, but only when
  its name has no space, since no key has one: `[[Situated knowledge]]` isn't
  listed.

Each listed key comes with the bibliography's nearest, two edits at most, as
"did you mean marsh2024a?" (`nearKey`). Of two as near, one that starts with
the missing key wins, since Better BibTeX adds a letter to a key it changes.

A link to a note of your own is never listed. That includes a paper note
without the citation key property, even one named for its key after Better
BibTeX changed that key. Without the property, nothing tells it from a note
of your own, so the property is what keeps the warning. 1.x had a **Papers
folder** setting for that, and 2.0.0 doesn't. With no keys at all, as without
a bibliography, there's nothing to cite from, and nothing is listed.

The filter is the only place that decides what cites, so the check can't
disagree with the export. A `--bibliography` under **Pandoc arguments**
counts, because pandoc reads it in both runs. The filter runs before
`--citeproc`, because citeproc can only cite what the filter has already made.

## Writing them

**Insert citation** picks a work from the bibliography, the same `.bib` the
export cites from, so whatever it offers can be cited. It writes `[[key]]`,
or the paper's note by its name when a note has the key in its citation key
property, so the link resolves in the vault and lands in the paper's
backlinks. Tab asks for a page, which goes in the label: `[[key|key, p. 4]]`.
Typing `@` and a few letters searches the same works and writes the same
link. `-@` writes it with a `-` against the key, as `[[key|-key]]`, and
Shift+Enter or Shift+click writes it the other way round from Enter. A
page typed after `#` goes in the label, as Insert citation's does:
`@key#12` writes `[[key|key, p. 12]]`. `citeQuery` decides when an `@` starts a search.
**Add page to citation** puts a page in a link already written, the way the
label rules above read it. **Toggle author in citation** puts a `-` against
the key in the label, or takes it off: `[[key]]` becomes `[[key|-key]]`, and
a label of your own becomes the key, with its page, since the export reads
nothing else in it. All of these are in the core's `core/writing.ts`, which
reads the locator words from the same list as the filter: `LOCATOR_TERMS`,
held to the filter's by a test.

## Showing them

With **Show citations as they read** on, Live Preview and Reading view draw a
link that cites as its citation, in the words an export gives it:
`[[jacobs2024]]` as (Jacobs & Marsh, 2024) under APA, and as its footnote's
number under a footnote style. Nothing is written in the vault: the note keeps
the link, and the export reads the link.

- **Pandoc makes the words.** `CitationRenderer`
  (`src/commands/render-citations.ts`) runs the export's own steps on a
  document of the note's links, each a paragraph of its own and in the note's
  order (`citationsDocument`): `prepare`, the filter, citeproc and
  `after-citeproc.lua`, with the bibliography and the style as an export has
  them, the note's own `csl` and `lang`, and no reference list. Pandoc arguments
  don't come along. `shownCitations` reads each paragraph back from pandoc's
  JSON: a citation's words, or null for a link that came back as words. So
  which links cite and how a label is read are the filter's, and nothing
  repeats them.
- **Footnote styles.** Under a footnote style pandoc makes each citation a
  footnote (`Shown.footnote`), and the note shows its number, with the
  footnote's words on hover. `footnoteNumbers` counts them as an export
  does: your `[^id]` and `^[…]` footnotes and the citations', in order.
  Citations the filter puts together share a number, and so does a
  citation's footnote and one of yours that `after-citeproc.lua` joins: only
  a stop or nothing between them, and for yours before a citation, no stop
  after the citation, past which citeproc would move its footnote. A citation
  in a footnote of yours has no number, and shows its words. A reference to
  a footnote that isn't defined stays words, as in an export, and pandoc's
  own `[@key]` isn't counted. A citation's number is drawn the way Obsidian
  draws a footnote, `[3]`: in Reading view inside a `sup.footnote-ref`, and
  in Live Preview with the classes of its `[^1]`, `cm-footref
  cm-hmd-barelink`. Your own footnotes get the export's numbers too
  (`OwnFootnote`). In Reading view that's each `sup.footnote-ref` Obsidian
  drew, in order, when a section has as many as the note refers to there,
  and each item of the list at the end, by where the note first refers to it
  (`listNumbers`). In Live Preview each `[^id]` is drawn as `[n]` until the
  cursor is on it. One written in place, `^[…]`, is left as Obsidian draws
  it, since its words would be hidden. In source mode a citation that's a
  footnote stays as written, raised and grey like Obsidian's `[^1]` there
  (`.due-credit-source-footnote`). The rules were checked against real
  exports under Chicago notes. They repeat what the filter and
  `after-citeproc.lua` do, so a change there changes them too. Where they
  still differ: a citation in an indented code block, in inline math, or in
  a table cell next to a footnote of yours, which the note counts
  differently from pandoc, and a citation in an embedded note, which only
  the export counts.
- **A citation with no words.** A style can print nothing for a citation, as
  MLA does for one without the author or a page, since the sentence names the
  author. `shownCitations` keeps it, with empty words and its key, and it
  shows as grey empty brackets, `( )` (`styles.css`), whose tooltip names the paper
  (`silentHint`).
- **Which links.** `noteLinks` finds the wikilinks and the Markdown links to
  notes, `[x](a)`, which an export reads as wikilinks (the core's
  `markdownLinks`), in order. None in code, in a comment, in the properties
  or as an embed: `proseOnly` blanks what an
  export leaves out, place for place. Neighbouring citations are drawn one by
  one, where an export puts `[[a]]; [[b]]` in one pair of brackets. A
  citation in a note embedded here counts in an export's footnote numbers
  and not in the note's.
- **When.** `CitationRuns` in `core/render-state.ts` decides, for each note. A note renders when
  it's first drawn, and again half a second after its links stop changing.
  An answer that's out of date stays on screen until a newer one comes, so a
  citation never flashes back to its link (`shownFor`). Every note's answers
  go out of date after a change to a setting a citation's words depend on
  (`citationSettings`, a second after typing in it stops), to the
  bibliography, or to a note's citation key property, read for every note
  when Obsidian starts. A note's own go out of date after a change to its
  `csl` or `lang` (`citationProperties`), and no other property. A note keeps
  three answers, so Live Preview's text and Reading view's, which differ
  until the note is saved, don't take turns asking. A run that finishes after
  a newer one, or after everything went out of date, is dropped. A
  renamed note keeps what's known about it, and a deleted paper note makes
  every note ask again.
- **In Live Preview** the whole link is replaced, and comes back as written
  while the cursor or a selection touches it. What goes where is `livePlan`.
  A click opens it with `openLinkText`, and a hover asks for Obsidian's page
  preview, as on a link. While you type, the links move with the text, and
  the note is read for links again once typing stops for 300 ms, since a
  long chapter takes a while to read. Which links an edit leaves, and where,
  is `throughEdit`. The note's editor leaves a table's lines alone
  (`tableRanges`), since Live Preview draws a table as a block; a table cell
  being edited draws from the note's editor, as under Reading view below. A
  table Obsidian shows as its lines, as while a search marks a match in it,
  then shows its citations as links.
- **In Reading view** the rendered link keeps working as a link and only its
  words change. The whole note renders, and a section's links are matched to
  the ones Obsidian drew, in order, by target (`readingPlan`). A section
  Obsidian gives no source for, and a link inside an embedded note, is left
  as it is. Each section is drawn at once from the answers there are, then
  again once pandoc has answered, each time from the link as Obsidian drew
  it. Reading view draws again when a note's answers go out of date, and
  Obsidian draws it again when the note is saved.
- **Tables and callouts in Live Preview** are drawn as blocks while the cursor
  is outside them, the same way, without their lines: those come from where
  the editor says the block starts (`blockLines`). Such a block waits for
  pandoc when it's first drawn, also when an editor asked a moment before
  (`needsAnswer`), and is drawn again from the answers there are when its
  note's citations change: at once when it's in view, and otherwise once
  it's back in view, since the editor shows it again without drawing it anew. A table draws each cell on its own, and a cell is
  only its part of the row (`tableCell`).
- **A table cell being edited** has an editor of its own, holding only the
  cell. It shows what the note's editor has for its links, with `|` in a
  label read as the note's `\|` (`asInTable`), and asks pandoc nothing. Its
  footnote numbers come from the same cell in the note (`numbersInPart`),
  found by its row and column once it's on the page, or by its text
  (`findCell`) before. While you type, its numbers move with the text until
  the note has your change, and a footnote citation whose number it can't
  tell stays as written. It counts the cursor only once it has focus
  (`cursorShown`), as Obsidian does: it's made with its cursor at the cell's
  start, and a citation there shown as its key would widen the cell Obsidian
  holds at its drawn width. Clicking right at a citation's start or end still
  shows it as written, and the column takes a frame to widen.

When a setting is wrong or there's no pandoc, links show as links, without a
notice, since the settings tab says so already. When pandoc runs and fails, a
notice says why, once. Either way the note tries again when it's next drawn,
half a minute later at the earliest.

## The agreement with Paper Trail

[Paper Trail](https://github.com/jorritvanderheide/obsidian-paper-trail) writes
one form: **Insert annotation** quotes a passage with a citation to its page,
by the paper note's name, `[[name|name, p. 12]]`, or `[[name]]` when the
annotation has no page. With Better BibTeX the note is named for its key and
has it in `citekey`. Without Better BibTeX it's named for its author, title and
year and has no key, so its citations export as words. The check before an
export doesn't list them, since nothing tells such a note from one of your own. Its side is in Paper Trail's
[`docs/citations.md`](https://github.com/jorritvanderheide/obsidian-paper-trail/blob/main/docs/citations.md).
A new form is read before Paper Trail writes it, so no note is ever written in
a spelling an export or a post doesn't know: the core learns it and is tagged,
Due Credit and In the Open are released on that core, and only then does Paper
Trail write it. Paper Trail 2.1.0 names a note for a key with a colon or a
slash with a dash. Its citations need Due Credit 1.7.0 or In the Open 1.4.0 for
a colon, and Due Credit 1.8.0 or In the Open 1.5.0 for a slash.

## Using the filter on its own

The core's [`pandoc/wikilink-citations.lua`](https://codeberg.org/BW20/obsidian-citation-core/src/branch/main/pandoc/wikilink-citations.lua)
works with pandoc without the plugin, for citations and nothing else. The order
matters:

```sh
pandoc chapter.md \
  --from=markdown+wikilinks_title_after_pipe \
  --lua-filter=pandoc/wikilink-citations.lua \
  --bibliography=Literature/library.bib \
  --citeproc \
  --output=chapter.docx
```

For a `.tex` file, as the LaTeX export before 2.0.0 made, replace the last
two lines with `--natbib -o chapter.tex`. The citations then come out as
natbib's `\citep` commands, for your own LaTeX document to typeset.

Everything the plugin does to a note before pandoc runs is the plugin's, so by
hand pandoc keeps your comments, and a Word file carries every property of the
note inside it, tags and all.
