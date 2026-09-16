# ADR-0191: Both Books Carry What They Were Made Of

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `C8`, "把笔记那本书做成同一个形状")
* **Scope**: `apps/web/src/pages/NotesPage.tsx`,
  `scripts/book-pictures-probe.mjs` (new), `scripts/lib/zip-entries.mjs` (new, the
  reader `scripts/workspace-archive-probe.mjs` used to keep to itself);
  `ADR-0085` (Word carries pictures), `ADR-0154` (the diary book does),
  `ADR-0101` (the note book exists), `ADR-0002` (derived from the text)

## Context

Two books come out of this application: the **diary** (`ADR-0154`) and the
**notes** (`ADR-0101`). Both call the same writer, `exportBookToEpub`, which
takes an optional `loadAsset` — the reader that turns `file:` links into parts of
the package.

The diary book has passed it since `ADR-0154`; the Word export has passed it
since `ADR-0085`. The **note book did not**, so a note full of photographs
exported as a book full of file names. Nothing said so: the export succeeded, the
book opened, the pictures were simply not in it — the same document answering the
same question two ways, which is the kind of difference this register keeps
finding and this ADR exists to remove.

The two books also differed in a smaller way: the diary's title page says what it
holds (`日记 · 2026年9月14日 – 2026年9月16日`, derived from the entries), while the
note book's said only `笔记`.

## Decision

### 1. The note book packs its pictures

`NotesPage` hands `exportBookToEpub` the same attachment reader the diary book
and the Word export use (`attachmentLoader`), so a `file:` link that can be read
becomes a part of the package and the chapter points at it. One that cannot be
read keeps its label, exactly as it does in those two — the application does not
invent a picture.

### 2. The title page says what it holds, without reading the clock

`笔记 · 共 N 篇`: the count comes from the chapters being exported, the same way
the diary book's date range comes from its entries. The clock is deliberately not
involved — the same notes exported twice must be the same bytes (`ADR-0085`), and
a timestamp would break that for a title page nobody asked to be current.

### 3. One zip reader, for the probes

Reading a zip by its headers stopped being something one probe does: it is now
`scripts/lib/zip-entries.mjs`, used by the workspace-archive probe and by this
one. Two probes each walking the headers would be two answers to "what is in this
file".

## Consequences

* **Measured in the running application** (`scripts/book-pictures-probe.mjs`,
  the demo workspace): a note is written, a 1×1 PNG is attached through the same
  path a paste takes (`attachFiles`), and 「所有笔记（一本 EPUB）」 is exported —
  13 parts, the picture among them **byte for byte**, `chapter-2.xhtml` pointing
  at it as `src="media/journal/attachments/<id>.png"`, and
  **EPUBCheck 5.1.0: 0 fatals / 0 errors / 0 warnings / 0 infos** on the result.
* **Falsified the other way**: without the reader the same probe fails with
  `书里没有那张图` and lists the parts the book does have — measured, then put
  back. The page's own test fails the same way.
* **`C8` is one step shorter**: what is left of the note book is the **cover
  image** and "by folder" (which needs a definition of a group of notes first);
  the two books are otherwise one shape.
* **Named, not hidden**: a picture whose bytes cannot be read is still a label
  (the package cannot hold what the workspace could not hand over); the archive
  exports (`所有笔记（压缩包 · md/html）`) still do not copy attachments — they
  write text, and the workspace zip is the thing that carries files
  (`ADR-0180`); the book's title still does not name a date range, because notes
  have no day of their own (`day: ''` in the index) and inventing one from the
  file's modification time would be inventing history.

## Alternatives considered

* **Leave the note book text-only and say so in the menu.** Rejected: the diary
  book one menu away carries pictures, so "the note book is the text one" is a
  rule nobody could remember, and the file it produced looked complete.
* **Put the date range in the tour title** (from the notes' modification times).
  Rejected: `ADR-0020` keeps a file's time on the carrier and calls it something
  that may be missing; a book title is the last place to guess it.
* **Copy attachments into the archive exports too.** Rejected for now: those are
  text archives, and the workspace zip already answers "give me the files".
* **Have each probe read zips its own way.** Rejected: two readings of one format
  is how a probe starts measuring itself.

## Compliance

* `apps/web/src/pages/NotesPage.test.tsx` — the note book's package contains the
  picture's part (**fails without the reader**).
* `packages/orgdown-export/src/epub.test.ts` — the writer's own side: a picture
  is packaged once however many chapters point at it.
* `node scripts/ui-probe.mjs scripts/book-pictures-probe.mjs --seed demo` — the
  measurement in Consequences, including EPUBCheck.
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
