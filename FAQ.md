# Frequently asked questions

Can't find your answer here? Please
[open an issue](https://github.com/jorritvanderheide/obsidian-due-credit/issues/new/choose).

- [Getting it to run](#getting-it-to-run)
- [Citations](#citations)
- [Footnote styles](#footnote-styles)
- [The exported file](#the-exported-file)
- [Other](#other)

## Getting it to run

### "Couldn't find pandoc. If you installed it, set the full path to it in Settings → Due Credit. …"

Due Credit runs the pandoc you installed, and it didn't find one on your
PATH, or on a Mac in the folders its installers use. Obsidian doesn't always
see the same PATH as your terminal, so it can miss a pandoc that's there. To find yours, run `which pandoc` (macOS,
Linux) or `where pandoc` (Windows) in a terminal, and set Settings → Due
Credit → **Pandoc** to the path it shows.

If that finds nothing, install pandoc from
[pandoc.org](https://pandoc.org/installing.html), and restart Obsidian. On a
computer where you can't install programs, download pandoc's zip file, unpack
it anywhere, and set **Pandoc** to the full path of the `pandoc` program
inside it.

### "Couldn't find pandoc at "…". Check the path in Settings → Due Credit, or set it back to "pandoc"."

The path in **Pandoc** doesn't lead to a pandoc. Fix the path, or set it back
to `pandoc`, and Due Credit uses the pandoc on your PATH.

### "Couldn't run pandoc at "…". Check the path in Settings → Due Credit: it should be the pandoc program, not the folder it's in."

Something is there at the path in **Pandoc**, but it isn't a program Due
Credit can start. Usually it's a folder. After you unpack pandoc's zip file,
for example, it's easy to set the path to the folder you unpacked, like
`pandoc-3.13`, where it should be the program inside it. That's
`bin/pandoc` in that folder on macOS and Linux, and `pandoc.exe` on Windows.
The code in brackets at the end of the message, like `EACCES`, is what your
computer said.

### On a Mac, Due Credit can't find pandoc, xelatex or typst

An app you start from the Dock doesn't see the folders your terminal adds to
the PATH. Due Credit also looks in the folders their installers use:
`/usr/local/bin`, `/opt/homebrew/bin` and `/Library/TeX/texbin`. If yours is
somewhere else, run `which pandoc` or `which xelatex` in a terminal to find
it, and give Due Credit its full path. For pandoc, that goes in Settings → Due
Credit → **Pandoc**. For a PDF engine, add `--pdf-engine=/full/path/to/xelatex`
under **Pandoc arguments**, with the path `which` showed. The settings tab
says under **Pandoc** which pandoc and PDF engine it found.

### "Your pandoc is version …, and it needs to be 3.6.4 or later. Update pandoc, or set the full path to a newer one in Settings → Due Credit."

The pandoc Due Credit found is older than 3.1.1, and can't read the links in
your note at all. Update it from [pandoc's website](https://pandoc.org/installing.html).
If you have a newer pandoc somewhere else, set its full path in **Pandoc**.

### "Your pandoc is version …, which turns some citations into plain text. Update it to 3.6.4 or later."

Pandoc 3.1.1 to 3.6.3 runs, but leaves some citations as plain text without
saying so. A citation key with a colon, like `[[smith:2017]]`, stays text, and
so does a link to a heading. Sometimes every citation stays as written.
Due Credit says this on every export, and under **Pandoc** in the settings, and
exports anyway.
Ubuntu 24.04 and Debian 13 install a pandoc in this range. Update it from
[pandoc's website](https://pandoc.org/installing.html), or set the full path
to a newer one in **Pandoc**.

### A PDF export fails, but Word works

A PDF needs xelatex, which comes with a TeX distribution such as
[TeX Live](https://tug.org/texlive/) or [MiKTeX](https://miktex.org/), or
[typst](https://typst.app/open-source/), which is one small program. Install
one, and restart Obsidian so it sees the new PATH. With both installed, Due
Credit uses xelatex. To use typst anyway, add `--pdf-engine=typst` under
**Pandoc arguments**.

### "A PDF needs xelatex, which comes with a TeX distribution, or typst, and Due Credit can't find either. …"

Due Credit looked for both on your PATH, and on a Mac in the folders their
installers use, and found neither. Install one, as above. If you just
installed it, restart Obsidian, which reads the PATH when it starts.

### "Your TeX distribution doesn't have the LaTeX package …, which the PDF needs."

A small TeX distribution, like BasicTeX on a Mac or a fresh MiKTeX, leaves
out packages that pandoc's PDF uses. With TeX Live, install the one it names
with `tlmgr install` and its name, in a terminal. MiKTeX's console can
install it too, or install packages by itself when you allow it. If more
keep coming, the full TeX Live has them all.

### "The PDF asks for the font …, and xelatex can't find it on your computer."

A `-V mainfont=` under **Pandoc arguments** names a font that isn't
installed. Install it, or check how its name is spelled. Without a
`mainfont`, Due Credit uses the Open Sans it brings along. Typst doesn't stop
at a font it can't find: it warns, and the PDF comes out in another font.

### "The PDF needs …, and pandoc can't find it."

A `--pdf-engine` under **Pandoc arguments** names a program pandoc can't
find on your PATH. Install it, or take the argument out. If it's installed
already, restart Obsidian so it sees the new PATH.

### "There's no bibliography at …"

Settings → Due Credit → **Bibliography** points at a file that isn't there.
Point it at the `.bib` file Better BibTeX exports, or clear it to export
without citations.

### "Due Credit reads a .bib file, and … isn't one, so no link would become a citation. …"

Settings → Due Credit → **Bibliography** points at a file of another kind,
like a CSL JSON export. Due Credit's filter reads keys from a `.bib` only. In
Zotero, choose File → Export Library…, pick the format Better BibTeX, tick
Keep updated, and point **Bibliography** at the `.bib` file it saves.

### "Your Pandoc arguments give … as a bibliography, and Due Credit reads keys only from a .bib file, …"

A `--bibliography` under **Pandoc arguments** points at a file of another kind,
like a CSL JSON export. Due Credit's check and its filter read citation keys
only from a `.bib`, so every link to a paper in that file would come out as
plain text. Export that library from Zotero as Better BibTeX too, and give
pandoc the `.bib`.

### "Your Pandoc arguments give … as a bibliography, and there's no file there. …"

A `--bibliography` or `-M bibliography=` under **Pandoc arguments** names a
file that isn't there. A path that doesn't start with `/`, `C:\` or `~`
starts from your vault. Fix the path, or take it out and use **Bibliography**
instead.

### "Due Credit couldn't read the bibliography at …. Check that the file is there and that you can open it."

The bibliography is there, but Due Credit couldn't open it. Usually another
program has it locked, or your user account isn't allowed to read it. Check
that you can open the file in a text editor, then export again.

### "There's no citation style at …"

The style chosen under **Citation style** is no longer in Zotero's styles
folder, `~/Zotero/styles`: maybe you removed it in Zotero. Pick another one
there, or install it again in Zotero (Settings → Cite). If you picked the file
with **Another .csl file…**, it was moved or deleted: pick it again where it
is now.

If you moved Zotero's data folder, Due Credit doesn't find its styles, and the
list has only Chicago author-date and **Another .csl file…**. Choose that, at the end of
the list, and pick the style in the `styles` folder of your Zotero data
folder. For one note only, give it a `csl` property with the full path to a
`.csl` file, like `csl: ~/Zotero-data/styles/apa.csl`.

### "Due Credit couldn't read the citation style. Check that you can open the file, or choose another style in the note's csl property or in Settings → Due Credit → Citation style. (…)"

The style is there, but Due Credit couldn't open it. Usually your user
account isn't allowed to read it, or the path points at a folder. The path and
what your system said are at the end, in brackets. Check that you can open the
file in a text editor, or choose another style: in the note's `csl` property
when the note names one, and under **Citation style** otherwise.

### "There's no Word template at …"

Settings → Due Credit → **Word template** points at a file that isn't there.
Point it at a `.docx` file, from your vault or with a path starting with `/`
or `~`, or clear it to use pandoc's own styles. Only Word exports need it, so
PDF and Markdown still work.

### "Your Pandoc arguments include …, which Due Credit can't pass on to pandoc, because …"

Due Credit takes care of where the file goes, how the note is read and the
format. An argument that changes one of those, like `-o`, `-f`, `-t` or a
defaults file, can't be passed on. The message says why, and
[Settings](docs/settings.md#pandoc-arguments) in the docs has the full list.

### "Your Pandoc arguments include …, which pandoc would export instead of the note. …"

Pandoc reads a word that isn't an option's value as a file to export. Usually
it's a value whose option is missing, or a value with spaces that needs quotes:
`-V "mainfont=TeX Gyre Pagella"`.

### "Pandoc can't use your Pandoc arguments. It said: …"

Before an export, Due Credit asks pandoc what it makes of your **Pandoc
arguments**, and pandoc couldn't read them. What pandoc said comes after the
colon. "Unknown option --tco", for example, is a typo in `--toc`. Fix the
argument in Settings → Due Credit → **Pandoc arguments**, or take it out, and
export again.

### "The properties of … have a mistake in them, so Due Credit can't export it. …"

Something in the note's properties can't be read, like a quote that isn't
closed. Open the note in source mode, where Obsidian shows what's wrong, and
fix it. Due Credit won't export the note without its properties, because the
author and date would go missing without a word.

## Citations

### A link came out as plain text instead of a citation

The key isn't in your bibliography. Usually Better BibTeX changed the key, or its
auto-export hasn't run since you added the paper. Due Credit lists these links
before it exports, with the key it most likely became when there's one close
by, so you can fix them first. A link to one of your own notes
always exports as its words. That's on purpose, because your reader can't open
your vault.

A paper note needs the **Citation key property**, `citekey` by default, or a
name that is its key. Without either, Due Credit can't tell it from a note of
your own, so a link to it exports as its words. The property is also what
keeps the warning before the export. A note named for its key but without the
property cites as long as the key stays the same. When Better BibTeX changes
that key, a link to it exports as its words, and it isn't listed.
[Paper Trail](https://community.obsidian.md/plugins/paper-trail) writes the
property for you.

### "There's nothing to cite in … yet. …"

**Insert citation** read your bibliography and found no papers in it. Usually
Better BibTeX hasn't exported anything to it yet. In Zotero, choose File →
Export Library…, pick the format Better BibTeX, tick Keep updated, and save
it over the file the message names. Once the papers are in it, they show up
in the picker.

### "Due Credit can't show your citations as they read, so they show as links. …"

**Show citations as they read** runs pandoc with your bibliography and
citation style, the way an export does, and pandoc stopped with an error. The
rest of the message says what, in the same words an export would use, and the
answer in this FAQ for those words fixes both. Once it's fixed, the citations
show the next time you open the note, or type or click in it, half a minute
after the error at the earliest. If you'd rather
see the links, turn off Settings → Due Credit → **Show citations as they
read**.

When citations show as links without a message, look in Settings → Due
Credit. A bibliography or pandoc that can't be found is said there, and not
again in a message.

### Two citations next to each other show in two pairs of brackets

In your note, `[[marsh2024]]; [[okafor2019]]` shows as (Marsh, 2024);
(Okafor, 2019), each link with its own words. An export puts them in one pair
of brackets, as (Marsh, 2024; Okafor, 2019). The export is right, and only
what the note shows differs.

### A citation shows as grey empty brackets, ( )

Your citation style prints nothing for that citation. MLA does this for a
citation that leaves the author out and has no page, like
`[[baumer2011|-baumer2011]]`: MLA cites by author and page, and your sentence
already names the author. An export prints nothing there either, and the paper
is still in the list of works cited. Hover over the brackets to see which paper it
is. To print something, add a page, as in `[[baumer2011|-baumer2011, p. 4]]`,
which gives (4). Or leave out the `-`.

### Under a footnote style, my footnotes show other numbers than I wrote

Due Credit numbers citations the way an export does, with your own footnotes
counted in, and gives your footnotes the export's numbers too. So a note with
a citation and then `[^1]` shows them as [1] and [2], as the export does. Put
the cursor on a footnote to see what you wrote. A footnote written in place,
`^[…]`, keeps Obsidian's look in Live Preview, and counts all the same.

A citation written as pandoc's own `[@key]` isn't counted. After one, the
numbers in the note are one lower than in the export.

### My citation came out as "((Marsh 2024))"

Don't put your own parentheses around a citation, because the export adds
them. Write `as shown [[marsh2024]]` instead of `as shown ([[marsh2024]])`.

### Better BibTeX changed a key, and my old links broke

If the paper has a note with a `citekey` property, links to that note keep
working once the property has the new key. Due Credit cites whatever key the
property holds, whatever the note is called. Links that use the old key
directly need updating.

### How do I name the author in my sentence?

Run **Toggle author in citation** with the cursor on the citation. It puts a
`-` against the key: `Marsh [[marsh2024|-marsh2024, p. 12]] argues` becomes
"Marsh (2024, 12) argues". Or write `As @marsh2024 argues`, the way pandoc
does it.

### Can I write `[[marsh2024#p. 12]]`?

Yes, a page after `#` works when it starts with a number, `§`, or a locator
like `p.` or `ch.`. But Obsidian takes it for a heading the paper's note doesn't
have. `[[marsh2024|marsh2024, p. 12]]` works better, and it's what
**Insert citation** writes when you press Tab for a page.

### Which link forms are there?

The README covers the common ones. [Citations](docs/citations.md) in the docs
lists every form Due Credit reads.

### Can I cite only from one Zotero collection?

Yes. Due Credit cites from the one `.bib` file in **Bibliography**, so export
only that collection. In Zotero, right-click the collection, choose Export
Collection…, pick the format Better BibTeX, tick Keep updated, and point
**Bibliography** at the `.bib` file it saves. Only that collection's papers
are offered after `@` and by **Insert citation**, and a link to any other
paper exports as its text. Settings are per vault, so a vault for one paper,
course or talk can have its own collection. Better BibTeX gives a paper the
same key in every export, so your links still work if you later point
**Bibliography** at your whole library.

## Footnote styles

### How do citations work with a footnote style?

With a style like `chicago-notes-bibliography` or `mhra-notes`, each citation
becomes a footnote, after the punctuation that follows it, and the reference
list is headed Bibliography. A citation inside a footnote of your own becomes
part of its sentence, and a citation next to one of your footnotes shares it.

### Under a footnote style, the author is missing from the footnote

That's the `-` against the key. It says your sentence names the author, and
that leaves them out of the footnote too. Under a footnote style, you usually
want the author in the footnote, so drop the `-`. If you switch a draft from an
author-date style to a footnote style, read those citations again.

## The exported file

### Can I update the citations in Word, as with Zotero's Word plugin?

No. In the Word file, a citation and the reference list are ordinary text,
formatted in your citation style. Zotero's Word plugin writes fields that it
can update later, and that needs Zotero running while the file is made. Due
Credit only reads your bibliography and never talks to Zotero.

Your note is where the citations live. If a supervisor asks for a change,
make it in the note and export again. Comments in the Word file are only for
you to read: copy what you want to keep into the note first.

### Why aren't my tags and properties in the Word file?

That's on purpose. Word keeps every property pandoc gives it inside the file,
where anyone you send it to can find them. Your tags, and anything else you
use to organise your vault, would go along with it. Only `author`, `date`,
`lang`, `abstract`, `keywords`, `subtitle` and `reference-section-title` make
it into the file.

### How do I set the author and date?

Add `author` and `date` to the note's properties.

### Can I call the reference list something else?

Set `reference-section-title` in the note's properties, for example
`Literatuur` for a Dutch text.

### How do I use my university's Word styles?

Set **Word template** to a `.docx` with the styles you want. To start from
pandoc's default styles, run
`pandoc -o reference.docx --print-default-data-file reference.docx`, open it in
Word, change the styles, and save it. For one note only, like a paper for a
journal, give it a `reference-doc` property with the template's path instead.
See [A style and template for one note](README.md#63-a-style-and-template-for-one-note).

### "This note's csl property asks for a citation style at …, and there's no file there. …"

The note's own `csl` property names a style that isn't there. Use the name of
a style Zotero has installed, such as `apa`, or a path from your vault or
a full path, or one starting with `~`. Take the property out, and the note exports with
the setting's style.

### "This note's reference-doc property asks for a Word template at …, and there's no file there. …"

The note's own `reference-doc` property names a Word file that isn't there.
Give the path to the `.docx`, from your vault, a full path, or one starting
with `~`.
Take the property out, and the note exports with the setting's template.

### "… is a web address, and Due Credit doesn't download anything. …"

**Citation style**, or a note's `csl` property, names a style by its web
address, like `https://www.zotero.org/styles/apa`. Pandoc would download it,
and Due Credit doesn't go online. Install the style in Zotero, then pick it
under **Citation style**. In a note's `csl` property, use its name, `apa`, or
download the `.csl` file and give its path, from your vault, a full path, or
one starting with `~`.

### How do I change the PDF's font, paper size or margins?

It depends on the program that makes your PDF, which Settings → Due Credit
→ **Pandoc** names. With xelatex, add to **Pandoc arguments**:
`-V "mainfont=TeX Gyre Pagella"` for a font you have installed,
`-V papersize=letter` for US letter, and `-V geometry:margin=2.5cm` for the
margins.

With typst, the font works the same way, and US letter is
`-V papersize=us-letter`. Typst stops at `papersize=letter`, and it leaves
`-V geometry:…` out. For the margins, put them in a file of their own, like
`margins.yaml` in your vault:

```yaml
margin:
  x: 2.5cm
  y: 2.5cm
```

Then add `--metadata-file=margins.yaml` to **Pandoc arguments**.

### Why can't I save the export inside my vault?

That way an export can never replace a note. A Markdown export saved next to
its note, under the same name, would overwrite it. Save it anywhere outside the
vault.

### My `\newpage` shows up as text in the export

Since 1.8.0, a backslash exports as it shows in Obsidian, so a Windows path or
code in a quote comes out whole. A LaTeX command you meant for a PDF now needs
to say so: write `` `\newpage`{=latex} `` instead of `\newpage`, and pandoc
passes it on to LaTeX as before.

## Other

### A message says "This is a bug. Please open an issue"

Due Credit ran into something it should never meet. One case is a report
from the check before the export that it can't read. Another is an error
nobody wrote a message for, which starts "Due Credit ran into something it
didn't expect." It isn't something a setting can fix. Please
[open an issue](https://github.com/jorritvanderheide/obsidian-due-credit/issues/new/choose)
with the whole message, what you were doing, and your Due Credit, Obsidian
and pandoc versions. In the unexpected one, the text in brackets at the end
helps most.

### Can I use the citation filter without Obsidian?

Yes. The filter, [`pandoc/wikilink-citations.lua`](https://codeberg.org/BW20/obsidian-citation-core/src/branch/main/pandoc/wikilink-citations.lua), works with pandoc on its own, for
citations. [Citations](docs/citations.md#using-the-filter-on-its-own) in the
docs shows the command.

### Does it work on mobile?

No. Due Credit runs the pandoc you installed, and only Obsidian's desktop app
can run a program.

### Why don't the commands have hotkeys?

You already have hotkeys Due Credit knows nothing about, and a default that
collides with one of yours is worse than no default. Pick your own in Settings
→ Hotkeys.
