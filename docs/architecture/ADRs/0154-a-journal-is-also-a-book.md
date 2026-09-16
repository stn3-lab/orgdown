# ADR-0154: A Journal Is Also a Book, and It Is Read Forward

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `C8`; `F-OI-001` US-OI-001.2)
* **Scope**: `packages/orgdown-export` (`journal-book.ts`), `apps/web`
  (`features/journal-export/use-journal-export.ts`,
  `features/journal-export/components/ExportMenu.tsx`,
  `features/journal-export/model/attachment-loader.ts`, `pages/JournalPage.tsx`);
  `F-OI-001`, `F-DP-006`; `ADR-0007` (the waterfall is a reading of the files),
  `ADR-0101` (a book of notes), `ADR-0118` (anchors, title page, page breaks),
  `ADR-0086` (pictures travel with the document or stay labels), `ADR-0085`
  (deterministic exports)

## Context

The journal can leave the application as Markdown, as a standalone HTML document,
as a PDF through the print dialog, and as a copy of its own files. The notes list
has one more shape: **a book** (`ADR-0101`) — one chapter per note, a table of
contents, a title page. The journal never got that shape, and the feature document
has listed it since it was written: `F-OI-001` US-OI-001.2 asks for the collection
as an EPUB, and "把日记条目装成一本书" has been sitting in the register under `C8`.

The gap is not machinery. `exportBookToEpub` already renders a title page, a nav,
one chapter at a time and a package pictures can travel in. What was missing was
the decision about what a journal's chapters *are* — and the shape of the answer
is the interesting part, because the timeline and a book disagree about direction.

The waterfall is read **newest first**, and that is deliberate: it is what just
happened (`ADR-0007`, `ADR-0034`). The other exports inherit that order, because
they are "what is on screen leaving as a document" — the same entries, in the same
order, so that a person who exported what they were looking at gets what they were
looking at. A book is not a snapshot of a view. It is an artifact with a first
page, and a diary read from the end backwards is a diary nobody reads.

## Decision

### 1. A chapter is a day, and the chapters run oldest first

`journalBookChapters(bundle)` groups the entries by their day — the same day the
waterfall groups by, and the same day the entry lives in (`ADR-0007`) — and emits
one chapter per day, **sorted by day ascending**. Inside a day, the entries keep
the order they were written in, joined by one blank line, which is what separates
two entries in every other rendering of the same text.

This is the one place where the book deliberately differs from the other exports
in that menu, and the difference is the point: the others are what is on screen;
this one is read.

### 2. Its title says which stretch of days it covers

`journalBookTitle(bundle)` answers `日记 · 2026年9月14日 – 2026年9月16日` — the
range taken from the entries themselves, never from a clock, so the same journal
exports to the same bytes (`ADR-0085`). One day gives one date, and a bundle with
no entries gives `日记`.

A book that a person keeps has to say which part of their life it is: the shelf it
lands on will have several of them.

### 3. The scope is the scope of the menu

The chapters hold the entries the page is showing — the search results or the
waterfall, exactly what the other items in that menu export — and **the notes a
search matched become chapters of their own**, after the days, in the order they
appear. A book that silently dropped half of what was on screen would be a book
about something else, and the menu already promises one scope
(`exportToMarkdown` does the same).

### 4. Pictures travel with it

An entry that links to a picture is a diary with a photograph in it, so the export
hands the book an asset loader built from the attachment repository
(`attachmentLoader`) — the same arrangement the Word export uses (`ADR-0085`).
What cannot be read stays the label it was written with (`ADR-0086`); nothing is
invented and nothing is broken.

### 5. Where it lives

One function in the export package (`exportJournalToEpub`) and one method on the
journal's own export hook (`exportBook`), with a menu item and a command beside
the other formats — the same arrangement as every other export, so the palette and
the menu cannot drift (`F-OE-002`).

## Consequences

* **Measured on the running application** (`demo` dataset, real browser): the
  timeline's 导出 menu offers `日记（一本 EPUB）`, the download arrives as
  `orgdown-journal.epub`, and unpacking it gives
  `OEBPS/chapter-1.xhtml … chapter-5.xhtml` whose headings are
  `2026年6月15日 周一`, `2026年8月31日 周一`, `2026年9月7日 周一`,
  `2026年9月12日 周六`, `2026年9月14日 周一` — the days on screen, oldest first —
  with `dc:title` `日记 · 2026年6月15日 – 2026年9月14日` and the spine in the same
  order. **EPUBCheck 5.1.0 says `0 fatals / 0 errors / 0 warnings / 0 infos`**,
  the same bar `ADR-0101` and `ADR-0118` were held to.
* **A year of entries is now a thing a person can keep**: the journal's output is
  no longer only an editing format or a print job, and the entry texts are the
  same text — rendered by the same Org renderer the HTML export uses, so a book
  and a document cannot disagree about what an entry says.
* **Named, not hidden**:
  * **The notes list's book is unchanged**: it still has no cover, no range in its
    title and no pictures (`ADR-0101`), and this record does not quietly change
    it. Bringing the two books to one shape — pictures for the notes book, a range
    for both — is one decision, not two, and it is not this one.
  * **No cover image** (`F-OI-001` 待做): the title page is text, and an image
    would need a place to come from.
  * **No by-folder or by-tag selection**: the chapters are the days on screen,
    because that is what the menu promises; picking *which* days is done by
    searching first and exporting what the search shows.
  * **Entry timestamps are not printed inside the day**: the day heading says the
    day, and an entry is prose. What the app's own reading surface shows
    (`ADR-0122`'s moment on the card) is a screen convention; a book's day chapter
    is the text, and adding `09:12` to each entry is a decision about a diary's
    typography that nobody has made.
  * The **EPUB's own metadata keeps the epoch** as its modification time: the file
    says nothing about when it was written, so exporting twice gives the same
    bytes (`ADR-0085`).

## Alternatives considered

* **Keep the screen's order (newest first).** Rejected: the other exports are
  snapshots of a view and this one is an artifact; a diary that starts at the end
  is a diary for nobody, and the nav would read as a countdown.
* **A chapter per entry** instead of per day. Rejected for this slice: an entry is
  a thought and a day is a chapter of a life — and a chapter per entry would put
  five hundred chapters in a table of contents built from a month of notes.
* **Reuse `exportToHtml` and wrap it in an EPUB** (a document as a book, rather
  than a book of days). Rejected: `exportToEpub` gives one chapter, so the reader
  would get a single five-thousand-word page and a nav with one line in it.
* **Put the range in a subtitle rather than in the title.** Rejected for this
  slice: `exportBookToEpub`'s title page is a title and a count, and the EPUB's
  own metadata has one title field — a range that lived only on the title page
  would be missing from the shelf, which is where it matters most.
* **Include the pictures only when the caller has them** (as the notes book
  does). Rejected here: the journal is where photographs are, and an export that
  loses them is an export that loses the diary.

## Compliance

* `packages/orgdown-export/src/journal-book.test.ts` — grouping by day with the
  entries' own order, the reading order across days, the notes a search matched as
  chapters of their own, the empty bundle, the three shapes of the title, the
  package's nav/spine/chapters, and byte-for-byte determinism.
* `apps/web/src/features/journal-export/components/ExportMenu.test.tsx` — the menu
  offers the book beside the formats and runs it.
* `apps/web/src/pages/JournalPage.test.tsx` — the palette's `导出成一本书（EPUB）`
  downloads an `application/epub+zip` whose `content.opf` names the day and whose
  package holds the entry that was written.
* Measured on the running application: the observations in Consequences,
  screenshotted (`/tmp/journal-book-menu.png`), with the exported book validated by
  EPUBCheck 5.1.0 (`0 fatals / 0 errors / 0 warnings / 0 infos`).
* `pnpm verify` — the whole gate.
