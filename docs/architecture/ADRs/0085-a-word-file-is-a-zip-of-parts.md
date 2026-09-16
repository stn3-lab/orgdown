# ADR-0085: A Word File Is a Zip of Parts

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-export` (`src/zip.ts`, `src/docx.ts`, `src/index.ts`);
  `apps/web` (`features/journal-export/model/export-document.ts`,
  `features/journal-export/components/ExportSectionDialog.tsx`,
  `shared/lib/dom/download-bytes.ts`, `pages/NotePage.tsx`); `F-DP-006` US-DP-006.2/.3,
  `F-OI-001`; `ADR-0063` (the export reads the document's own grouping), `ADR-0002` (the files
  are the truth), `ADR-0050` (one switch for what the network may read — the scheme rule);
  R58 (pandoc is a universal converter, and we do not shell out to it)

## Context

The export has been able to write Markdown, HTML and (through the browser's own print dialog) PDF
since `F-OI-001`. `F-DP-006` US-DP-006.3 names the format people actually send each other:

> 当用户选择导出为 PDF 或 **DOCX** 等格式时，能够选择不同的导出模板或自定义样式…
> 以便于 我可以生成符合特定要求的专业文档。

Two things stood in the way, and one of them had been recorded as a reason not to bother:

* **A `.docx` is a zip.** `F-OI-001`'s own note said the zip writer was 优先级低于其它待办,
  because what it buys for a *bundle of files* is only "a folder rather than a document". That
  reasoning was about the zip as a *destination*; as a *substrate* it is the only way to write
  the two formats the PRD names and the application does not (Word, and later EPUB);
* **Word's own rules are long.** WordprocessingML has a part for everything, and a renderer that
  tries to carry all of it carries none of it well.

## Decision

### 1. A small, deterministic zip writer, with no dependency

`zipEntries` writes local headers, a central directory and an end record, with CRC-32 for each
entry. Three properties are deliberate:

* **deterministic.** The DOS timestamp every zip entry carries is fixed (1980-01-01) rather than
  read from the clock, because a zip has no timezone and an export that differed by whoever ran
  it could not be compared or diffed. Nothing reads that field to show a date — a document says
  its own date — and the same parts produce the same bytes, which is what lets the tests assert
  them;
* **no dependency.** Compression is the platform's own
  (`CompressionStream('deflate-raw')`), used through the stream API rather than through `Blob`
  and `Response`, because this package is compiled for the browser *and* for the node programs
  that share it. When a platform has no encoder — or refuses these bytes — the entry is
  **stored**, which the format has always allowed, and the export still works;
* **nothing clever.** Entries are written in order, without explicit directory entries; readers
  synthesize directories from the paths.

A general writer, not a Word-shaped one (`ADR-0002`'s habit of keeping one thing in one place):
the next format that needs a container gets this one, not another.

### 2. Word carries what a note is made of

`exportToDocx` renders an `ExportDocument` into the parts a `.docx` needs, and the mapping is the
point of the record:

| Org | Word |
| :--- | :--- |
| the document title | the `Title` paragraph style, and `dc:title` in the file's properties |
| `* Heading` … `****** Heading` | Word's own `Heading 1`–`Heading 6`, with `outlineLvl` set, so Word's navigation pane shows the outline |
| prose | paragraphs, with consecutive lines kept as one paragraph (`ADR-0063`) |
| `- item`, `1. item` | real Word lists (`numbering.xml`), indented by the item's own nesting |
| `- [X] item` | the same list with `☒` / `☐` in front — a checkbox is a value, and Word's form controls are not something a note should quietly become |
| `#+BEGIN_QUOTE` | the `Quote` style |
| `#+BEGIN_SRC` … | the `Code` style, a paragraph per line, monospace and shaded |
| a table | a real Word table, bordered, first row bold, with the column alignment Org declared |
| `-----` | a paragraph with a bottom border |
| `*bold*`, `/italic/`, `_underline_`, `+strike+` | runs with `w:b` / `w:i` / `w:u` / `w:strike`; the markers are punctuation and are dropped |
| `=code=`, `~verbatim~` | a monospace run |
| `[[https://…][label]]` | a real hyperlink (`w:hyperlink` and a relationship), for `http`, `https` and `mailto` |
| `[[file:…png][label]]` | the picture itself, when the caller can read the file and it is PNG or JPEG |
| a drawer (`:PROPERTIES:`) | nothing: metadata about the document is not prose in it |

The inline grammar is not re-decided here: runs come from core's own tokenizer
(`tokenizeOrgLine`), which is why `*粗*、` is **not** bold — `、` is not one of Org's post
characters (`org-syntax` §5.17), and a Word file that disagreed with the reading surface about
what the text says would be the export inventing markup.

Three things are left out on purpose, rather than half-carried:

* **a link Word cannot open.** A `file:` path, a relative path, a block name and an `orgdown:`
  reference stay as their label. Word cannot follow them, and a link nobody can follow is worse
  than the words — the same rule the HTML export applies to schemes;
* **a picture it cannot draw.** An SVG, or a workspace that cannot read the bytes, leaves the
  label in place. A broken picture icon is worse than a name;
* **a creation date.** `docProps/core.xml` carries the title and no `dcterms:created`: a real one
  would come from the clock, and the same text would stop exporting to the same bytes. A field
  that would be wrong is worse than a field that is absent.

## Consequences

* `F-DP-006` US-DP-006.3's DOCX half is met for one document — a whole note, one section, or a
  selection — from the menu the other two formats are in, and the section dialog offers Word
  beside Markdown and HTML.
* The archive writer is the substrate for **EPUB** and for a bundle of per-note files, which are
  now an afternoon each rather than a research project.
* Styles are Word's own rather than hand-painted runs: a reader can restyle the document, and the
  navigation pane sees the outline, which is what "professional document" means in practice.
* The export is one-directional: it writes `.docx` and does not read it. `F-DP-006` US1 AC7 is
  about *importing* Word and stays open.
* Determinism means the tests can compare archives byte for byte, and two exports of unchanged
  text a year apart are identical — the property a diff wants.

## Alternatives considered

* **A library** (`docx`, `jszip`, `pizzip`). A dependency for a format we render ourselves, in a
  repository that keeps its dependency list short on purpose — and the writer here is a hundred
  lines with a hundred lines of tests.
* **Store every entry, never deflate.** Simplest, and it makes a text-heavy document two to three
  times larger for no reason.
* **Bundle `.md` files into a zip instead.** What the feature doc called lower priority, and it
  was right: a folder of Markdown is what the workspace already is. A *Word file* is what the
  workspace cannot be.
* **A date from the clock, or a made-up one.** See §1: a zip has no timezone, and an export that
  changes by itself breaks the comparison the tests rely on.
* **Heading styles by name only** (`<w:pStyle w:val="Heading1"/>` without `outlineLvl`). It works
  until a reader opens the navigation pane and finds nothing.
* **Carry `#+BEGIN_SRC` as a table with one cell.** Clever, and it stops being a code block in
  every program that looks at it.
* **Reference pictures instead of embedding them.** The point of the format is a file that
  travels; a link to a path on somebody else's laptop does not.

## Compliance

* `packages/orgdown-export/src/zip.test.ts` — files round-trip **read back with node's own
  `zlib`** (so the writer is not graded by its own reader); binary parts survive byte for byte;
  the same parts produce the same archive; the CRC-32 of `hello` is the canonical value; a stored
  entry is still an entry; an empty archive is written.
* `packages/orgdown-export/src/docx.test.ts` — the parts a reader needs are all present; the title
  and headings become Word's styles; lists and checkboxes become lists and marks; a table is a
  table with a bold header row; inline markup becomes runs and its markers do not; a safe link is
  a hyperlink with a relationship while a `file:` link stays words; a readable PNG is embedded
  with its own size, and an unreadable one stays its label; values are escaped; a drawer is left
  out; the same document is the same bytes.
* `apps/web/src/features/journal-export/model/export-document.test.ts` — the text formats answer
  with text and a `.md`/`.html` name; `docx` answers with bytes, a `.docx` name and the Word MIME
  type; the picture reader is asked for the attachment rather than guessed at.
* `apps/web/src/pages/NotePage.test.tsx` — 导出笔记 → 整篇（Word） hands bytes named after the note
  to the binary download, and the bytes begin with `PK`.
* Measured **outside** the application, which is the only measurement that counts for a file
  format: an export produced by the running application (`docs/guides/ui-probes.md`, the `demo`
  dataset, the note with a table, a checkbox list and a source block in it) was downloaded by a
  real browser, written to disk, and opened by **LibreOffice** through the runtime's own
  `soffice` in headless mode. `--convert-to txt` extracts the title, the heading, the table's
  cells, the checkbox list, the source block's lines and the link's label; `--convert-to html`
  shows the structure an office suite understood — one `ul`, one `ol`, one `table`, and the
  heading as a heading.
* `pnpm verify` — the whole gate.
