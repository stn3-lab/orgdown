# ADR-0091: A Word File Is Read by Unpacking It

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-import` (`src/zip-read.ts`, `src/docx.ts`, `src/markdown.ts`'s
  `KeptLine`, `src/index.ts`); `apps/web` (`features/note-import/model/import-notes.ts`,
  `features/note-import/components/ImportNotesDialog.tsx`); `F-DP-006` US1 AC1/AC7,
  `F-DP-006` US1 AC2; `ADR-0075` (an import says what it could not read), `ADR-0085` (a Word
  file is a zip of parts), `ADR-0079` (HTML and OPML are read conservatively);
  `docs/guides/importing-notes.md`

## Context

`F-DP-006` US1 AC7 asks for Word documents, and the export side has been writing them since
`ADR-0085`. Reading one is the mirror image, and it was the last of the formats the PRD names
that this application could **write** but not **read** (Markdown, HTML, OPML and plain text
arrived in `ADR-0075`/`ADR-0079`).

Two things made it a different kind of job from those four.

**A `.docx` is not text.** The import pipeline was built on text: the dialog read each file as
a string, and the planner decided by extension what to do with it. A Word file is a package —
the text lives inside XML parts, deflated — so the pipeline has to be handed **bytes** for it,
and the planner has to be able to wait for an answer.

**The reader has to open a zip.** The writer in `@orgdown/orgdown-export` packs one; nothing
here unpacked one. And the first implementation of that reader was wrong in a way only a real
file shows: it read the local headers, and LibreOffice (like several other writers) leaves the
sizes out of them and puts them in a data descriptor *after* each entry — so every part came
back "compressed input was truncated". The **central directory** always carries the sizes, and
that is what a reader has to use.

## Decision

### 1. A zip reader in the import package, reading the central directory

`readZipEntries` finds the end record from the end of the file, walks the central directory,
and takes each part's bytes by inflating the range the *directory* names — checking the local
header only for where the data starts, since the two may disagree about the length of the name
and extra fields.

It inflates with the platform's own decoder (`DecompressionStream('deflate-raw')`), in the same
shape the writer uses (`ADR-0085`), and it is written in this package rather than shared with
the writer: a reader and a writer that share code share their bugs, and the two have to agree
about a *format*, not about an implementation.

What it does not do stays named: directories (synthesized from the paths), encryption (a lock
we cannot open is not a note), and zip64 (a document that large is not one a person wrote).

### 2. The Word mapping is a table with a reason for each row

| Word | Org |
| :--- | :--- |
| a paragraph style named `Heading N`, or `w:outlineLvl` | `*` … `******` |
| a `Title` paragraph, or `dc:title` in the package | the note's title |
| any other paragraph | a paragraph |
| `w:numPr`, with `numbering.xml` saying bullet or decimal | `-` or `1.` items, indented by `w:ilvl`, **numbered as Word counted** |
| `w:b`, `w:i`, `w:u`, `w:strike` on a run | `*bold*`, `/italic/`, `_underline_`, `+strike+` |
| `w:hyperlink`, when the address is one a reader can follow | `[[url][text]]` |
| `w:tbl` / `w:tr` / `w:tc`, and a row Word marked with `w:tblHeader` | an Org table, with a rule row only when Word said so |

A heading is recognised the way Word means it — the paragraph's own outline level, or a style
that names one — rather than by guessing from bold text, which is how a document that merely
*looks* bold ends up with headings nobody wrote. A list keeps the numbers Word showed, per
numbering and per level, because Org does not renumber a list when it draws one. One marker per
run: this reader does not nest emphasis, and neither does the application's own tokenizer, so a
run that is bold *and* italic keeps the stronger of the two.

### 3. What is inside the package is reported, not extracted

A Word file's pictures and embedded objects live in the package (`word/media/…`,
`word/embeddings/…`). The import pipeline copies files the user's disk shows it — the picker
hands over a folder's worth of `File`s, and the plan resolves links against those — and a file
inside somebody else's package is not one of those.

So they are **reported**: `KeptLine` gains `packed`, and the plan says
「N 处图片或嵌入对象在文档包里，这次没有取出来」. Extracting them is a real feature (the
converter would hand back media alongside the note, and the plan would have to carry bytes that
no picker produced) and it is named as the next step rather than half-built here.

### 4. The pipeline learns about bytes

`ImportSource` gains an optional `bytes`, the planner becomes `async`, and the empty-file rule
becomes "no text **and** no bytes" — a package's content is not its (empty) text field. The
dialog reads a `.docx` as an `ArrayBuffer` and everything else as text.

This is the smallest change that keeps one plan for every format: the plan is still what the
user reads before anything is written, whatever the file was.

## Consequences

* `F-DP-006` US1 AC7 is met for the shape of document people actually send: headings, paragraphs,
  lists, bold and italic, links and tables arrive; pictures are named as missing.
* The round trip works in both directions: export a note as `.docx` (`ADR-0085`), edit it in
  Word, import it back.
* The import dialog accepts `.docx` now, and the planner waits — which is also what any future
  package format (ENEX, a zip of Markdown) will need.
* Still open, and named: **pictures inside a package** (above), **ENEX** (AC5) and **Notion**
  (AC6) — both of which need something this application does not have (a note-level XML
  database, a cloud export), and neither of which is a one-turn change.
* A `.docx` that is not a Word file at all (a zip with no `word/document.xml`) is **reported**
  rather than thrown: the plan says so, and the rest of the batch goes on.

## Alternatives considered

* **A zip library** (`fflate`, `jszip`). A dependency for a format whose parts are already
  reachable with the platform's decoder, in a repository that keeps its list short on purpose.
* **Read the local headers.** The first attempt, and wrong for real files: several writers put
  the sizes in a data descriptor after the entry, and the reader reported truncated input for
  every part of a LibreOffice document. The central directory exists for this.
* **Convert the package to HTML first** (as `pandoc` would). A second conversion between the
  file and the note, and the mapping would then be pandoc's rather than one this repository can
  test row by row (`ADR-0075`).
* **Number every list item `1.`.** What the first version did, and the reading surface draws
  what the file says — so an imported list read "1. 1. 1." rather than the list Word showed.
* **Extract pictures now.** The honest version of it is a pipeline change (media a converter
  produces, carried into the plan as bytes), and half of it would be pictures that appear in
  the note as links to files that were never written.
* **Guess headings from bold paragraphs.** A document that uses bold for emphasis would arrive
  with headings nobody wrote.

## Compliance

* `packages/orgdown-import/src/zip-read.test.ts` — deflated and stored parts, binary parts byte
  for byte, directories skipped, a file that is not an archive and a truncated one answered with
  nothing rather than an exception; the archives are built with **node's own `zlib`**, so the
  reader is not graded by our writer.
* `packages/orgdown-import/src/docx.test.ts` — headings by style name and by `outlineLvl`, the
  title from the package and from the first heading, paragraphs kept apart, run formatting with
  the spaces outside the markers, formatting a later run switched off, bullets and numbers with
  Word's own counts, a table with and without Word's header row, a link a reader can follow and
  one it cannot, a picture reported as `packed`, entities decoded, a package that is not a Word
  document, and a stored part read as happily as a deflated one.
* `apps/web/src/features/note-import/model/import-notes.test.ts` — a `.docx` is read from its
  bytes and the plan says what is inside it; a `.docx` with no bytes is still an empty file; and
  every existing format's behaviour is unchanged by the planner becoming asynchronous.
* Measured with a file this application did **not** write: a document with a heading, bold text,
  a bullet list, a numbered list and a table was converted to `.docx` by **LibreOffice**, then
  imported through the running application (`docs/guides/ui-probes.md`, the `demo` dataset,
  `--headless --convert-to docx`). The plan offered 「间隔重复 · 来自 source.docx」; the import
  reported 「已导入 1 篇」 and made `间隔重复-2` (never overwriting); and the note reads
  `* 间隔重复`, `忘记不是失败，是 *安排* 才是难点。`, `** 怎么安排`, the bullet items, `1. 甲`,
  `2. 乙` and the table — the document, as a document. The first run of that probe is also what
  found the data-descriptor bug.
* `pnpm verify` — the whole gate.
