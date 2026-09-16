# ADR-0086: A Book Is the Same Document, Packaged

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-export` (`src/epub.ts`, `src/html.ts`, `src/zip.ts`,
  `src/assets.ts`, `src/index.ts`); `apps/web` (`features/journal-export/model/export-document.ts`,
  `features/journal-export/components/ExportSectionDialog.tsx`, `pages/NotePage.tsx`);
  `F-DP-006` US-DP-006.2, `F-OI-001`; `ADR-0085` (a Word file is a zip of parts, and the zip
  writer this reuses), `ADR-0063` (the export reads the document's own grouping), `ADR-0050`
  (one switch for what the network may read — the scheme rule), `ADR-0002`

## Context

`F-DP-006` US-DP-006.2 names the formats a note should be able to leave in, and EPUB is among
them. It is the one that answers a question the others do not: **can I read my own notes
somewhere that is not a desk?**

Two things made it cheap, and one made it interesting.

* **Cheap:** an EPUB is a zip of XHTML parts with a manifest, and `ADR-0085` had just written a
  deterministic zip writer with no dependency. The ADR predicted EPUB would be "an afternoon each
  rather than a research project", and this is that afternoon being spent.
* **Cheap:** the document is already rendered by `orgToHtml`. A book is the same document with a
  cover sheet around it, so no second renderer was written.
* **Interesting:** the HTML renderer writes **HTML**, and an EPUB is **XML**. The difference is
  not cosmetic: a boolean attribute with no value (`<input disabled>`) is valid HTML and invalid
  XHTML, and a reader that cannot parse the chapter shows nothing at all.

## Decision

### 1. The chapter is the HTML export's own output

`exportToEpub` calls `orgToHtml` and wraps the fragment in an XHTML document; there is no second
Org renderer. What that required is the interesting part, and it is a **fix to the shared
renderer** rather than a post-processing pass in the book writer:

* a checkbox is written `<input type="checkbox" disabled="disabled" checked="checked" />` — the
  long form is valid in both languages, and the alternative (a fixer that rewrites boolean
  attributes) is a second place that has to remember what XML does not allow;
* the renderer's other void elements were already closed (`<br />`, `<img … />`, `<hr />`).

One renderer, two readers: the HTML export, the share page (`ADR-0050`) and the EPUB all draw the
same document, and the property that makes the book valid is now a property of the renderer.

### 2. Only the pictures that are in the package are pointed at

A picture link inside a book has to resolve to a part of the book. The writer therefore:

* asks the caller for the attachments the document references (`referencedImages`, which scans
  the body with core's own tokenizer — no second inline grammar, `ADR-0063`);
* packages the ones it could read, under `media/<the attachment's own path>` so two notes that
  reference `a.png` and `b/a.png` cannot collide, and the chapter's `src` is exactly the part's
  href — one rule, and no lookup table;
* and tells the renderer which files exist (`includesAsset`), so a picture it could not read is
  written as its **label**. A book with a broken-picture icon in it is worse than a book with a
  name in it.

### 3. A book narrows the link schemes

The renderer's default scheme list includes `orgdown:`, because the application is what opens
those links. A book has no application behind it: on a phone or an e-reader that link goes
nowhere, and the official validator says so (`HTM-025: Non-registered URI scheme type found in
href`). The book passes a narrower list (`http`, `https`, `mailto`) and such links are written as
their text — the same rule the Word export applies for the same reason (`ADR-0085`).

### 4. The package is the smallest one a reader accepts

```text
mimetype                    application/epub+zip — first entry, stored, never compressed
META-INF/container.xml      → OEBPS/content.opf
OEBPS/content.opf           metadata, manifest, spine (one item)
OEBPS/nav.xhtml             EPUB 3 navigation document
OEBPS/document.xhtml        the chapter
OEBPS/style.css             one small stylesheet
OEBPS/media/…               the pictures that were packaged
```

`ZipEntry` gained a `store` flag for the one rule the format has about its own archive: the
`mimetype` entry must be first and uncompressed, which is how a reader tells an EPUB from any
other zip.

The stylesheet is deliberately small — a reader has its own typography and its own night mode,
and a book that fights them is a book somebody turns down. What is stated is only what a reader
cannot infer: tables have borders, code is monospaced, pictures never exceed the page.

**`dcterms:modified` is the one field that cannot be omitted.** EPUB 3 requires it, so the
Word rule ("a field that would be wrong is worse than a field that is absent", `ADR-0085`) cannot
apply; it defaults to the epoch, and a caller that knows a real date may pass one. Determinism is
the reason: the same text exports to the same bytes.

## Consequences

* `F-DP-006` US-DP-006.2's EPUB is met for one document — a whole note, one section, or a
  selection — from the same menu as Markdown, HTML and Word, with the pictures it can read.
* A note can be read on a phone, an e-reader or in Books, which is a place a second brain
  otherwise never goes.
* **One note is one book.** A chapter per section, a nested table of contents, a cover image and
  pagination hints are a book built from a *set* of notes, and that is a different feature
  (`F-DP-006` US1's import side has the same shape with a folder).
* The HTML renderer is now XHTML-clean, which the share page inherits: a published page and a
  packaged book cannot disagree about what the document says, and the markup is one validator's
  two rules away from each other no longer.
* `safeUrl` takes the list of schemes it allows, so "which links may this document carry" is a
  parameter of the document rather than a constant of the renderer.

## Alternatives considered

* **A second XHTML renderer for books.** Two renderers, two answers to "what does this document
  say", and the drift would show up as a book that reads differently from the page.
* **Post-process the HTML into XHTML** (close the voids, expand the boolean attributes). It works
  until the renderer emits something the fixer does not know about, and the fixer is invisible to
  whoever changes the renderer next.
* **A library** (`epub-gen`, `epubjs`). The parts are six XML documents and a stylesheet, and the
  zip writer was already here.
* **Leave pictures as links into the workspace.** The point of a book is that it travels; a link
  to `journal/attachments/a.png` on somebody's laptop is not a picture.
* **Ship a picture the caller could not read as its `<img>` anyway.** A broken icon in a book is
  worse than the name the note already had.
* **Keep `orgdown:` links.** The validator warns, and no reader can follow one.
* **A real `dcterms:modified` from the clock.** Then two exports of an unchanged note differ,
  which is exactly the property `ADR-0085` refused to give up for the Word properties.

## Compliance

* `packages/orgdown-export/src/epub.test.ts` — the first entry is `mimetype`, stored and
  uncompressed; `container.xml` names the package a reader looks for; the OPF carries the title,
  the language, the required `dcterms:modified` and a spine; the chapter is XHTML with the
  document's title and its own headings shifted under it; the navigation document is there; a
  readable picture is packaged **and** pointed at by the chapter; a picture that cannot be read
  stays its label and the package does not grow a media part; the markup an XML parser must
  accept is asserted directly (`disabled="disabled"`, `<br />`, no unclosed void element); the
  same document exports to the same bytes; `referencedImages` finds each picture once.
* `packages/orgdown-export/src/html.test.ts` — the checkbox markup is the long form, with the
  reason stated where the markup is written.
* `apps/web/src/features/journal-export/model/export-document.test.ts` — `epub` answers with
  `application/epub+zip`, a `.epub` name, and bytes whose first entry is the mimetype.
* `apps/web/src/pages/NotePage.test.tsx` — 导出笔记 → 整篇（EPUB） hands those bytes to the binary
  download.
* Measured with the format's own reference implementation, which is the only measurement that
  counts here: **EPUBCheck 5.1.0** (the W3C validator, run from the runtime's Java) validated an
  `.epub` **downloaded from the running application** (`docs/guides/ui-probes.md`, the `demo`
  dataset) and reported **0 fatals / 0 errors / 0 warnings**. The same validator is what caught
  the two defects this record fixes — the boolean attribute (`RSC-016`) and the `orgdown:` scheme
  (`HTM-025`) — so the check is not a formality: it was red before, and it is green now.
* `pnpm verify` — the whole gate.
