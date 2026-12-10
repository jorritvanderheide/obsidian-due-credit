# A lean Due Credit: the spec

Built on 2026-12-10.

Settled on 2026-12-10. It says what Due Credit is once it's lean, what it
keeps, what goes, and what has to stay compatible. The decisions that were
open are marked **Decided**, with the reason.

The plan is to subtract from the core and write Due Credit's own `src/` fresh
to this spec, keeping the tests as the record of what was fixed once.

## 1. What it is

**Export a note to Word or PDF through pandoc, with its links turned into real
citations, and cite as you type.**

In your vault a citation is a link, `[[marsh2024]]`. It opens the paper, shows
a preview and lands in the paper's backlinks. Due Credit turns those links
into citations, with a reference list in your style, when the note leaves the
vault as a Word file or a PDF. While you write, `@` finds a paper in your
bibliography and writes the link for you.

## 2. What it does

1. **Export.** Word, PDF and Markdown. **Decided:** LaTeX goes (section 4).
2. **Links become citations,** read from one `.bib` file, the one Better
   BibTeX's auto-export keeps up to date, and formatted by citeproc in the
   style you choose: in the settings, or for one note in its `csl` property.
3. **The note reads as Obsidian shows it:** comments, embedded notes, images,
   footnotes, the H1 as title, Obsidian's line breaks.
4. **What you wrote for yourself stays behind:** comments, tags, and every
   property outside `DOCUMENT_KEYS`.
5. **The check before an export** lists the citations about to come out as
   plain text, with "did you mean" for a key that changed, and lets you export
   anyway.
6. **Cite as you type:** `@marsh` and Enter, `-@` without the author, `#12` for
   a page. **Insert citation** does the same from the command palette, and
   **Add page to citation** takes a page with spaces, like "ch. 3".
7. **Plain words when a PDF fails:** a missing LaTeX package, font or engine.

## 3. Not in Due Credit

Said here so they don't creep back in.

- **The built-in pandoc, until people ask for it.** It's the only way Due
  Credit works with nothing installed, and it costs the most code, upkeep and
  disclosure of anything here. Without it you install pandoc, or point
  **Pandoc** at the program from pandoc's zip file, which needs no admin
  rights, and the README's first step says so plainly. If people ask for it,
  it comes back as the one pandoc, with PDF through Chromium, not as a second
  path next to an installed pandoc. In the Open and Take the Floor lose it
  too, since they share the core, and for them it was the way to work with
  nothing installed: decide that for each of them when they're ported.
- **Settings shared with sibling plugins,** and their Copy buttons. The README's
  Works well with section says to give them the same bibliography and style.
- **Export again.** **Decided:** dropped. The save dialog remembers the
  folder, and the plugin stores no note paths.
- **LaTeX export.** **Decided:** dropped in 2.0.0. It brings natbib, biblatex
  and a format without a style, for people who mostly write in LaTeX already.
- **Several bibliographies, and CSL JSON.** One `.bib` file. A second one,
  like a lab's group library, can go under **Pandoc arguments** as
  `--bibliography=`, and cites, but isn't offered by `@` or Insert citation.
  Both were unreleased.
- **Zotero fields in Word,** a way back from Word or PDF comments, and drawing
  citations in the editor. Decided earlier.
- **A Word template of Due Credit's own.** Pandoc's default stays.

## 4. Commands

| ID | Name | Status |
| --- | --- | --- |
| `export-docx` | Export to Word | Keep |
| `export-pdf` | Export to PDF | Keep |
| `export-md` | Export to Markdown | Keep. **Decided.** |
| `export-tex` | Export to LaTeX | Drop, in 2.0.0. **Decided.** |
| `insert-citation` | Insert citation | Keep |
| `add-page` | Add page to citation | Keep |
| `toggle-author` | Toggle author in citation | Keep. **Decided:** small, and it changes citations already written. |
| `export-again` | Export again | Unreleased. Goes with section 3. |

Each export stays on a note's right-click menu. Commands ship without
hotkeys. `@` is a suggestion in the editor, not a command.

## 5. Settings

| Key | Setting | Status |
| --- | --- | --- |
| `pandocPath` | Pandoc | Keep. Without the built-in pandoc, a missing pandoc is an error that says how to install it. |
| `extraArgs` | Pandoc arguments | Keep, with its guards (`refused`, `--dump-args`). A `--bibliography` in it is no longer read by Due Credit itself (section 7). |
| `referenceDoc` | Word template | Keep. A note's `reference-doc` property wins. |
| `bibliography` | Bibliography | Keep. One `.bib` file, as in 1.9.1. |
| `keyProperty` | Citation key property | Keep. |
| `csl` | Citation style | Keep, with **Choose a citation style**. A note's `csl` property wins. |
| `literatureFolder` | Papers folder | Drop. The citation key property says what a paper note is. |
| `outputFolder` | Output folder | Drop. The dialog opens where the last export went, or in Documents. |
| `lastFolder` | (not shown) | Keep. |
| `exports` | (not shown) | Unreleased. Goes with Export again. |

Removing a key isn't breaking: the loader drops keys it doesn't know. Every
released `data.json` still loads, held by the test that loads each one.

## 6. What a note may contain

Every form read today stays read, because notes written for them exist:

- `[[key]]`, `[[@key]]`, `[[folder/key]]`, a key with `:` or `/`.
- A label around the key: a page, a prefix and suffix, `-key` for no author.
- A page after `#`: `[[key#p. 12]]`.
- A link to a paper note under any name, by its citation key property.
- A Markdown link to a note, read as the wikilink it means.
- Pandoc's `[@key, p. 12]`.
- Pandoc's bare `@key` in a sentence. **Decided:** kept. No longer reading
  it would turn citations already written into plain text without a word,
  the one failure worse than a stopped export.

Due Credit writes `[[key]]`, a page in the label and `-key`, and Paper Trail
writes `[[name|name, p. 12]]`. Those stay as they are.

## 7. The core, lean

**Stays:** reading a note as Obsidian shows it (`markdown.ts`), the filter,
citeproc after it, reading a `.bib`'s works for the picker, writing citations
(`writing.ts`), the PDF look through xelatex or typst, the plain PDF messages,
and the parts In the Open and Take the Floor need.

**Goes:** the built-in pandoc (`wasm.ts`, most of `built-in.ts`, half of
`pandoc.ts`, `seen` and `seenArgs`, the second run of the tests), `siblings.ts`,
the unreleased readers for CSL JSON and several files (`cslKeys`,
`cslEntries`, `worksIn`, `bibliographyPaths`, `read_json` in the filter), and
the TypeScript copy of the citation rule (below). A run takes one
`bibliography` again.

**Decided: pandoc does the check.** Today the check runs before pandoc, so the
rule for what cites is written twice, in Lua and in TypeScript, and held
together by tests. Instead:

1. The plugin gives the filter what only the vault knows, in a metadata file:
   each linked note's citation key. The filter points those links at their
   keys itself, so `citeByKey` and `renameInAlias` go.
2. A quick pandoc run with only the reading arguments and the filter writes
   the links it turned into words to a file, as `references-out` already does
   for posts, with the keys it read, for "did you mean". The check reads that,
   and sorts the links into paper notes and links to no note.
3. The TypeScript copies of `key_of`, `spelled` and `read_bib` go, with the
   tests that compare them to the filter and the list of known differences.
   A `--bibliography` under Pandoc arguments is then counted without any code
   of Due Credit's (`bibliographiesIn` goes).

The cost is one extra pandoc run before each export, a fraction of a second
with an installed pandoc. The picker still reads the `.bib` itself, for the
works it lists, and a test holds its keys to the filter's.

In the Open and Take the Floor can't build against the lean core until they're
ported, and keep their pinned core until then.

## 8. Compatibility

**It's 2.0.0.** Dropping the built-in pandoc stops exports for everyone who
relied on it, so it's breaking whatever else changes, and the LaTeX export goes
in the same release. The changelog names both, and a missing pandoc gets a
message that says how to install it. These still hold:

- The plugin ID `due-credit`, and the command IDs it keeps.
- Every released `data.json` loads, with every kept choice kept.
- Every form in section 6 reads as it does now, Paper Trail's included.
- Nothing is written in the vault but a citation at the cursor.

Shared text: without the download, Due Credit's disclosure opens with the
line the other plugins share, and every `CLAUDE.md` that describes Due
Credit's as different changes with it.

## 9. Order of work

1. Settled.
2. Core: remove the built-in pandoc and `siblings.ts`, with their tests and
   docs, one change each. In the Open and Take the Floor follow.
3. Core: pandoc does the check, if decided.
4. Due Credit: a fresh `src/` to sections 2, 4 and 5, against that core. The
   tests that load released settings come along.
5. Docs: the README, FAQ, SECURITY.md and `docs/` rewritten where this spec
   changes them. The disclosure gets shorter.
6. An adversarial review of the whole range, then the core's tag, the pins,
   and a release of all three.
