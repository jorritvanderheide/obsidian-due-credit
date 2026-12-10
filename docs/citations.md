# Citations

Everything about how a link becomes a citation, including the cases the README
leaves out. The rules are in `pandoc/wikilink-citations.lua`, and repeated in
`src/core/citations.ts` for the check before an export, both in
[obsidian-citation-core](https://codeberg.org/BW20/obsidian-citation-core), the
core Due Credit shares with its sibling plugins.

## What becomes a citation

A wikilink becomes a citation when a bibliography has an entry by that key,
in a `.bib` or `.bibtex` file or in a CSL JSON `.json` one: a key only in a
YAML one is never found. Each line of the **Bibliography** setting names one
file, and every file counts. Anything else exports as its words: a link to a note of your own reads
as the text Obsidian shows, never as a dead link.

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
`[[smith-2017|Smith]]` (`wikilinked` in the core's `core/markdown.ts`), so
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
pandoc prints "(typo?)" for it. That needs every bibliography to be a `.bib`,
`.bibtex` or CSL JSON file. With a YAML one, from the setting or under
**Pandoc arguments**, Due Credit can't tell which keys there are, and leaves it
to pandoc.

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
key cites that key, whatever the note is called. `citeByKey` in
the core's `core/markdown.ts` rewrites such links to the key before pandoc runs, because
the filter only knows a link's name, and also works by hand without a vault. A
key that the label repeats changes with it, so the label still spells the
citation out.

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

## LaTeX

A LaTeX export keeps the `\cite` commands, so the journal's own class formats
them: natbib's by default, or biblatex's `\autocite` with `--biblatex` in
**Pandoc arguments**, which a class with a footnote style makes a footnote. No
citation style is applied, because the class decides.

## The check before an export

Before running pandoc, the export lists every link that's about to come out as
words instead of a citation (`missing` in the core's `core/prepare.ts`):

- **A link to a paper note whose key the bibliography doesn't have.** A paper
  note is one with a citation key property, or one in the papers folder. The
  key is almost always one Better BibTeX changed, or the paper is newer than
  its last auto-export. A note in the papers folder without the property is
  looked up by its name, so one not named for its key lands here too, and the
  dialog says so.
- **A link to no note at all, whose name isn't a key either.** Insert citation
  links a paper that has no note by its key, so a paper cited before its
  auto-export ran lands here. A note not written yet does too, but only when
  its name has no space, since no key has one: `[[Situated knowledge]]` isn't
  listed.

Each listed key comes with the bibliography's nearest, two edits at most, as
"did you mean marsh2024a?" (`nearKey`). Of two as near, one that starts with
the missing key wins, since Better BibTeX adds a letter to a key it changes.

A link to a note of your own is never listed. The check reads the note before
any link is pointed at its key. It knows the keys of the **Bibliography**
setting and of every `--bibliography` under **Pandoc arguments**
(`bibliographiesIn`), from `.bib` and CSL JSON files only, as the filter does
(`referenceKeys`), so it lists a key that's only in a YAML bibliography: that
one won't cite.

## One rule, written twice

The filter decides what is a citation, and the core's `core/citations.ts` repeats its
`read_bib`, `key_of` and `spelled`, so the check can list the citations about to
be lost before pandoc loses them. Change one and the other follows. One table of
cases in `tests/pandoc.test.ts` ("one rule, written twice") runs through both. All three are in the core.

The filter runs before `--citeproc`, because citeproc can only cite what the
filter has already made.

## Writing them

**Insert citation** picks a work from the bibliographies, the same files the
export cites from, so whatever it offers can be cited. It writes `[[key]]`,
or the paper's note by its name when a note has the key in its citation key
property, so the link resolves in the vault and lands in the paper's
backlinks. Tab asks for a page, which goes in the label: `[[key|key, p. 4]]`.
Typing `@` and a few letters searches the same works and writes the same
link. `-@` writes it with a `-` against the key, as `[[key|-key]]`, and a
page typed after `#` goes in the label, as Insert citation's does:
`@key#12` writes `[[key|key, p. 12]]`. `citeQuery` decides when an `@` starts a search.
**Add page to citation** puts a page in a link already written, the way the
label rules above read it. **Toggle author in citation** puts a `-` against
the key in the label, or takes it off: `[[key]]` becomes `[[key|-key]]`, and
a label of your own becomes the key, with its page, since the export reads
nothing else in it. All of these are in the core's `core/writing.ts`, which
reads the locator words from the same list as the filter: `LOCATOR_TERMS`,
held to the filter's by a test.

## The agreement with Paper Trail

[Paper Trail](https://github.com/jorritvanderheide/obsidian-paper-trail) writes
one form: **Insert annotation** quotes a passage with a citation to its page,
by the paper note's name, `[[name|name, p. 12]]`, or `[[name]]` when the
annotation has no page. With Better BibTeX the note is named for its key and
has it in `citekey`. Without Better BibTeX it's named for its author, title and
year and has no key, so its citations export as words, and the check before an
export lists them. Its side is in Paper Trail's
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

Everything the plugin does to a note before pandoc runs is the plugin's, so by
hand pandoc keeps your comments, and a Word file carries every property of the
note inside it, tags and all.
