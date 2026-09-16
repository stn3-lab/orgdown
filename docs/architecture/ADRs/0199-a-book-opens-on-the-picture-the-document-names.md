# ADR-0199: A Book Opens on the Picture the Document Names

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0101` and `ADR-0118` both
  recorded as "still open: a cover image and a title page")
* **Scope**: `packages/orgdown-core/src/org/cover.ts` (`readDocumentCover`,
  `isCoverLine`), `packages/orgdown-export/src/epub.ts` (`coverParts`,
  `pictureItem`), `scripts/book-cover-probe.mjs`; `ADR-0086`/`ADR-0191`
  (pictures in a book), `ADR-0118` (the title page), `ADR-0196` (an extension
  point Org itself does not have)

## Context

An EPUB from this application opened on a title page it generated: the book's
title, how many chapters it holds, and the date when the caller gave one. Both
book records named the gap in the same words — `ADR-0101` ("**open**, and named:
… a **cover** image and a title page a reader opens first") and `ADR-0118`.

A cover is content, and content here is text somebody wrote. So the first
question was whether Org already has a way to name one. It does not: nothing in
Org 9.8.7's exporters reads a cover keyword — measured the way `ADR-0196`
measured `#+ALIASES:`, by looking for one and not finding it (`cover` in the
installed Org sources matches only `recover` and `discover`). That makes this the
same kind of decision as the alias keyword: an **extension point**, one line an
author writes, in a file that stays an ordinary Org file for every other
program.

## Decision

### 1. `#+COVER:` names a picture, the way every other attachment is named

```org
#+COVER: [[file:journal/attachments/封面.png]]
#+COVER: [[file:journal/attachments/封面.png][去年那一本]]
#+COVER: "journal/attachments/封面.png"
```

`readDocumentCover` reads the first such line and answers with **a path and a
label**: the path is the attachment's workspace path (`file:` dropped, exactly
what a `file:` link means everywhere else), and the label is the link's own
description, or the picture's file name when the author wrote none — which is
the label a picture in the text keeps when it cannot be read (`ADR-0086`).

An empty value is not a cover. `#+COVER:` with nothing after it is a keyword
waiting to be filled in, and picking a picture for it (the document's first
picture, its title, the first attachment in the folder) would be the application
deciding what somebody's book looks like.

### 2. A document covers the book it is exported as

* `exportToEpub` reads the cover from the document it is given.
* `exportBookToEpub` takes the cover of **the first chapter in reading order that
  names one**. A book built from a view has no file of its own to ask, and the
  chapter the caller put first is the one the reader opens on; a later chapter's
  `#+COVER:` describes that chapter's own document, which this export is not.

Both then add one part and one page:

* `cover.xhtml`, `epub:type="cover"`, holding `<img src="media/…">`, or the label
  in a `<p>` when the bytes could not be read;
* the cover page is **first in the spine**, before the document (single-document
  book) or before the title page (a book);
* the picture's own manifest item carries `properties="cover-image"` — EPUB 3's
  own way of saying which picture opens the book.

### 3. The title page stops calling itself the cover

The part that says what a book is was named `cover.xhtml` since `ADR-0118` while
its own `epub:type` said `titlepage`. Now that a book can have a real cover,
those two have to be different files: the title page is `titlepage.xhtml`, and
`cover.xhtml` is the picture. A reader told to "go to the cover" is sent to the
cover.

## Consequences

* A note, or any chapter of a book, can put a picture on the front of the EPUB it
  becomes. Nothing else about the package changes, and a book whose chapters name
  no cover is byte-for-byte what it was.
* The cover is read by the same reader the pictures are, so the two cannot drift:
  a picture that is both an illustration and the cover is **one part** in the
  package, and `referencedImages` no longer counts a `#+COVER:` line as a picture
  in the text (it would otherwise package a chapter's unused cover as weight).
* `pnpm verify` remains the gate; a book with a cover passes it like any other.

### Named, not hidden

* **The application does not offer to set a cover.** There is no button beside an
  image and no field in a dialog: the line is written in the text, like
  `#+TOC:` and `#+INCLUDE:`. A picker is a surface, and surfaces arrive with
  their own decisions (where it stands, what it does about a picture that is not
  in the workspace yet); nothing here forecloses it.
* **A book has one cover, and only the first chapter's counts.** A later
  chapter's `#+COVER:` is not a second cover and its picture is not packaged —
  a picture nobody will see is weight in somebody else's book. That is a rule
  about books, not about documents: export that chapter on its own and its cover
  is used.
* **A cover that cannot be read keeps the author's words**, in the page where the
  picture would have been. The alternative — no cover page at all — would drop a
  request silently, which is the failure this project keeps fixing.
* **`#+COVER:` does not add a picture anywhere else.** The reading surface, the
  editor's preview and the other export formats do not draw it; a cover is a
  book's front, not the document's first illustration.
* **A cover is not a thumbnail.** Nothing in the notes list or the timeline draws
  it, and the workspace does not remember it — the keyword is read at export
  time, like every other file keyword (`ADR-0002`).

## Alternatives considered

* **The first picture of the document becomes the cover.** Rejected: silent, and
  wrong for exactly the documents people export — a note whose first picture is
  a diagram would open a book on a diagram.
* **A workspace setting** (`.orgdown/config.json` names a cover image). Rejected:
  this is content, and `ADR-0002` keeps content in the text the user can read,
  copy, sync and hand to somebody else. A book of a *view* would also have to
  pick one setting per book.
* **`#+NAME:`/`#+CAPTION:` on an image, reused as the cover.** Rejected: those
  already mean "a block inside this document", and a book's cover is a statement
  about the book (`ADR-0018`).
* **Draw the cover into every format** (a first page in the HTML export, the
  Word file, the print view). Rejected for now: those are *documents*, and their
  first page is their title. A cover is the wrapper a book opens with, and the
  EPUB is where a reader expects one. Named here so it is a choice.
* **Put the picture in the title page instead of a page of its own.** Rejected:
  two different things again — a title page is text the application writes, and a
  cover is a picture the author chose; a reader that shows the first spine item
  as a cover would get the title text instead.
* **Name the image item `cover-image` and keep a second reference to the same
  file.** Rejected by measurement: EPUBCheck rejects it (`OPF-074`, "declared in
  several manifest item"). The first version of this record did exactly that and
  `scripts/book-cover-probe.mjs` caught it; one picture is one item, marked.

## Compliance

* `packages/orgdown-core/src/org/cover.test.ts` — the link, the quoted path, the
  label, the first line winning, an empty value not being a cover, and a keyword
  written in the middle of a document.
* `packages/orgdown-export/src/epub.test.ts` — a document opening on its cover
  with the picture as a part; the first chapter of a book answering for it while
  a later chapter's picture is not packaged; the label standing in when the bytes
  cannot be read; one part when the body also points at the cover; and a book
  that names no cover gaining nothing (**ignoring the document's cover fails
  three of these**).
* `node scripts/ui-probe.mjs scripts/book-cover-probe.mjs --seed demo` — a real
  note, a real attachment, two real exports: the single-note book opens on the
  picture (`media/…` byte for byte, one entry in the archive) and the notes book
  opens on the chapter that names it, with the title page after it. Both are
  handed to **EPUBCheck 5.1.0: 0 fatals / 0 errors / 0 warnings / 0 infos** —
  that checker is what caught the duplicate manifest item this record fixed.
  **With the cover line ignored the probe fails** ("包里没有 cover.xhtml").
* `pnpm verify` — the whole gate, which packages and checks the application.
