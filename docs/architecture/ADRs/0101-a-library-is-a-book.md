# ADR-0101: A Library Is a Book

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-export` (`src/epub.ts`: `exportBookToEpub`); `apps/web`
  (`pages/NotesPage.tsx`); `F-OI-001` US-OI-001.2; `ADR-0086` (a document as a book),
  `ADR-0096` (a note as a file of its own)

## Context

`ADR-0086` made **a document as a book**: one note, one EPUB, with the whole HTML renderer behind
it. `F-OI-001` asks for the other shape as well, and it is the one people reach for when they have
finished something: several notes that belong together, handed over as **one readable thing** —
a title, a table of contents, chapters in order — rather than a folder of files or a zip.

The pieces existed: the EPUB writer (mimetype first and stored, container, OPF, nav, stylesheet),
the per-note HTML rendering, the image packaging, and the chapter-heading rule `ADR-0096` wrote
down for per-note files.

## Decision

### 1. One chapter per document, in the order the caller gives them

`exportBookToEpub({title, chapters}, options)` writes `chapter-1.xhtml`, `chapter-2.xhtml`, … and
puts them in the spine in that order — the spine is the reading order, and the only place that says
it. The book's title is the package's `dc:title` and the nav's `<h1>`; each chapter's title is its
own `<h1>`.

### 2. A chapter follows the same rule a per-note file does

A chapter's own headings start **one level in** (`headingOffset: 1`), so a `*` section is an
`<h2>` under the chapter's `<h1>`. That is the rule `ADR-0096` settled for "one note, one file",
and a chapter and a file are the same idea: the note's title is the top of *its* document, not a
section of somebody else's.

### 3. Pictures are packaged once, and dead links stay labels

Every chapter's referenced pictures are collected **once** for the whole book: two chapters that
use the same screenshot are one part in the package, and both chapters' `src` are the same string
(`media/<path>`), so no map has to be kept. A picture that is not in the package stays its label,
and an `orgdown:` link becomes its label too — a book is read away from this application
(`ADR-0086`'s rule, unchanged).

### 4. It leaves through the same menu, over the same scope

「所有笔记（一本 EPUB）」 sits with the other export items on the notes page and exports exactly
what the list is showing — the filter included.

## Consequences

* A set of notes can be handed over as a book: title, table of contents, chapters, in an order the
  caller chose. `F-OI-001`'s "many notes as one document" now has both of its shapes — one file
  (`ADR-0085`/`0086`/`0096`) and one book (this).
* A book is still a **package of the same rendering**: the chapters are the reading surface's own
  HTML, so a table, a checkbox or a code block arrives in the book the way the note shows it.
* Still open, and named: **nested** chapters (a note's sections as sub-entries in the nav), a
  **cover** image and a title page a reader opens first, page-break hints (`break-before`), a book
  built from a **folder** rather than the current view, and exporting journal entries as a book
  (they are a timeline, not chapters).
* `pnpm verify` remains the gate.

## Alternatives considered

* **A zip of single-note EPUBs.** A library of books is not a book: no shared table of contents,
  no reading order, and every copy carries its own stylesheet.
* **One huge XHTML with every note as a section.** One file to render, and no per-chapter
  navigation — which is the feature.
* **Concatenate the Markdown and let a converter make the book.** A second converter between the
  note and the book, and the mapping would be that tool's rather than one this repository can test
  chapter by chapter (`ADR-0075`'s reason for not calling pandoc).
* **Put the nav document in the spine.** Some readers show it as a first page; the validator does
  not require it, and a table of contents that appears *before* the title is a page nobody asked
  for.
* **Rewrite the chapters' image paths into a flat directory.** The paths are the parts' hrefs
  because the parts are named after them — a flat directory would need a map, and the map is where
  two chapters' `a.png` and `b/a.png` would collide.

## Compliance

* `packages/orgdown-export/src/epub.test.ts` — one chapter per document in the given order (the
  spine is asserted, not assumed); the nav lists every chapter and the book's title; a chapter's
  own headings start one level in; a picture two chapters share is packaged **once** with both
  chapters pointing at the same part; the same book exports to the same bytes; a book with no
  chapters is still a valid package.
* Measured against the running application and **read by a program that is not ours**
  (`docs/guides/ui-probes.md`, the `demo` dataset): 「所有笔记（一本 EPUB）」 downloaded
  `orgdown-notes.epub` with three chapters (`chapter-1…3.xhtml`), a spine in that order and a nav
  listing the notes by title — and **EPUBCheck 5.1.0** reported *0 fatals / 0 errors / 0 warnings*.
* `pnpm verify` — the whole gate.
