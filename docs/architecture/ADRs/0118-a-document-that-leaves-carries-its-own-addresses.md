# ADR-0118: A Document That Leaves Carries Its Own Addresses

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-export` (`src/html.ts` — `sectionAnchors` and the heading branch of
  `orgToHtml`; `src/epub.ts` — `chapterToc`, `exportToEpub`, `exportBookToEpub`); `F-OI-001`
  (US-OI-001.1, US-OI-001.2); `ADR-0015` (a section reference is a fragment), `ADR-0018` (a named
  block is addressed inside its document), `ADR-0069` (the outline is a tree in a pane),
  `ADR-0101` (a library is a book), `ADR-0086` (a book is the same document, packaged),
  `ADR-0002`

## Context

Inside the application every section already has an address. `?section=<anchor>` opens a note at a
heading, `[[orgdown://note/<slug>#<anchor>]]` is how one section is linked from another, and both
read the same derivation: `headingAnchors` in `packages/orgdown-core`, which prefers a written
`:CUSTOM_ID:`, falls back to the title, and numbers repeats (`ADR-0015`, `ADR-0018`).

That address lived **only inside the application**. The renderer wrote
`<h2>为什么有效</h2>` — correct HTML, and unreachable: a page someone downloaded, a share link
(`ADR-0050`, `ADR-0066`) or a book chapter had no `id` for a fragment to land on, so the one thing
the application knows how to do with a section (point at it) stopped working at the moment the
document left.

The books had the matching hole, and `ADR-0101` had named it: its "still open" list was **nested
chapters in the nav, a title page a reader opens first, and page-break hints**. A chapter with ten
sections arrived in the table of contents as one row, and a collection of notes opened on chapter 1
without saying what the collection was.

Nothing was missing from the text. What was missing was the step that copies an address the
application already derives into the artifact, and the one place that decides which sections have
addresses at all.

## Decision

### 1. Every heading the renderer writes carries the anchor its own references use

`orgToHtml` puts the heading's anchor on the heading element:

```html
<h2 id="为什么有效">为什么有效</h2>
```

The anchor comes from `headingAnchors`, the same function `?section=` and the link completion read.
There is one derivation and two consumers, so a section is the same section inside and outside the
application, and no id is invented that the application's own links would not recognise.

### 2. A written name wins, and a heading without an address is not given one

`#+NAME:` and a heading's derived anchor share one namespace, and a written name wins
(`ADR-0018`). Two elements with the same id are a fragment that lands wherever the reader happens
to be, so `sectionAnchors` — the new export-side rule — drops the heading instead:

```org
#+NAME: 笔记
| 甲 | 乙 |

* 笔记
```

renders `<table id="笔记">` and `<h2>笔记</h2>`. The renderer and anything that lists a document's
sections ask this one function, so an exported page and a book's table of contents cannot disagree
about which sections have addresses.

### 3. A book's table of contents lists what a reader navigates by

Chapters, and under each chapter **its own sections**:

```xml
<li><a href="chapter-1.xhtml">为什么有效</a><ol>
  <li><a href="chapter-1.xhtml#记忆">记忆</a></li>
  <li><a href="chapter-1.xhtml#遗忘">遗忘</a></li>
</ol></li>
```

The nesting is the outline pane's rule (`ADR-0069`): a section is written inside the nearest one
above it that is shallower, so a skipped level (`*` straight to `***`) is one step in rather than a
level that does not exist. A chapter with no sections contributes no list, and a section that
decision 2 left without an address is not listed — a row linking to an id that is not in the part
is a link that does nothing.

### 4. A book of one document carries the same list

`exportToEpub` is *a document as a book*, and what a reader navigates by inside it are the note's
own sections. Its nav is the document's title with the same nested list under it, so "the sections
of a chapter appear under the chapter" holds whether the chapter is a note in a collection or the
whole book.

### 5. A book of many notes opens on a title page

One part that says what the book is: the title, how many chapters it holds, and the date **only when
the caller said when** — the clock is not read, because the same notes have to export to the same
bytes (`ADR-0085`'s determinism rule). It is first in the spine, and the table of contents is not in
the spine: a reader who opens a book should see the book, not its index.

### 6. A chapter starts on a fresh page

One line of CSS in the book's stylesheet (`break-before: page`, with the older
`page-break-before`): what a chapter is for. A reader that ignores the rule loses only blank space,
which is why it is a hint in the stylesheet rather than structure in the text.

### 7. Nothing is written, and no address is stored

An id is derived at export time from text that already existed. The workspace does not gain anchors
when it is exported — the text is the source of truth and ids would be an annotation derived from it
(`ADR-0002`), and the same note exports to the same bytes twice.

## Consequences

* A section link survives the document leaving: `#为什么有效` in a downloaded page, a published
  share page and an EPUB chapter is the anchor the application's own `?section=` and
  `[[orgdown://…#…]]` use. Everything that renders through `orgToHtml` inherits it — the PDF printed
  from the page, the share page (`apps/api/src/share/page.ts`), the per-note files inside the zip
  (`ADR-0096`) — because there is still one renderer.
* `ADR-0101`'s open list is closed for the three items it named: nested entries, a title page, and
  page-break hints. A ten-section chapter is now navigable from a reader's own table of contents,
  and a collection says what it is before chapter 1.
* A renamed heading changes its anchor in the export exactly where it changes inside the
  application — the same derivation, so the two never disagree about *which* address moved.
* **Deliberate, and named**: a heading that loses its derived name to a written block name is
  unaddressable in the export. It is not listed and it carries no id; the alternative is a second
  element with the same id, which is worse than a missing one.
* **Still open, and named**: a **cover image** (a picture the caller hands in, rather than a
  generated page), a book built from a **folder** instead of the current view, anchors for unnamed
  paragraphs (`F-OE-001`'s addressable-block work), Word bookmarks (`ADR-0085` writes Heading styles,
  which Word's navigation pane reads, but no fragment targets), and Org's own `#+TOC:` keyword —
  which no renderer reads: the table of contents this ADR describes is the book's `nav`, not a
  keyword in the note.
* Markdown is out of scope by its own grammar: it has no anchor syntax, so the Markdown export
  still writes an anchor only where a `#+NAME:` asked for one. A `{#id}`-style heading attribute is
  a Markdown-flavour decision, not this one.

## Alternatives considered

* **Keep the anchors inside the application.** Rejected: a link into a document that has left is
  exactly what someone sends to another person, and it is the export's job to make it work.
* **Number the sections instead** (`#section-1`, `#section-2`). Rejected: a second, invented address
  that no link inside the application uses, so a copied `?section=` link and the exported page would
  disagree about which section is which.
* **Give every heading an id and let collisions stand.** Rejected: duplicate ids are a fragment that
  lands at whichever element the reader's parser reaches first — a broken link that looks fine in
  the file.
* **Write the ids into the Org files.** Rejected: `ADR-0002` makes the text the source of truth and
  everything else derived. Export would then edit the notes it was asked to read, and the annotations
  would be indistinguishable from names the user wrote.
* **A flat table of contents, as `ADR-0101` shipped.** Rejected: the sections are what a reader looks
  for inside a chapter ("which part of this piece is the part about X"), and the anchors to link them
  now exist.
* **Read the clock for the title page's date.** Rejected: two exports of the same notes would differ,
  which breaks the diffability `ADR-0085` and `ADR-0086` were both written to keep.
* **Put the nav document in the spine so it opens first.** Rejected in `ADR-0101` and still true: the
  title page is what a book opens on.

## Compliance

* `packages/orgdown-export/src/html.test.ts` — a rendered heading carries its anchor
  (`<h2 id="two">Two</h2>`), and a heading whose derived anchor the document spent on a `#+NAME:`
  block carries none: the table keeps the only `id="notes"` on the page.
* `packages/orgdown-export/src/epub.test.ts` — a book of one document lists the note's sections in
  its nav, nested by their own depths; a chapter of a collection lists its sections under the chapter
  and a chapter with none contributes no list; the nav row for a section whose name a block spent is
  absent while the id really is in the part; the title page carries the title, the chapter count and
  the date the caller gave, is first in the spine, and is absent when no date was given; the stylesheet
  asks a reader to break before a chapter; the same book still exports to the same bytes.
* `packages/orgdown-core/src/org/anchors.test.ts` — the derivation itself (explicit `:CUSTOM_ID:`,
  repeats numbered, an empty title addressed by line), unchanged: this ADR copies an address, it does
  not define one.
* `apps/web/src/features/journal-export/model/export-document.test.ts` and `export-preview.test.ts` —
  the application's own path, including the preview, which *is* the export: the headings it renders
  carry `id="summary"` and `id="detail"`, so a preview cannot show a page the export would not write.
* Read by a program that is not ours: two books written by the package's own writer
  (`exportToEpub`, `exportBookToEpub`) and handed to **EPUBCheck 5.1.0** — *0 fatals / 0 errors /
  0 warnings / 0 infos* for both a one-document book (a note with two sections, a table bearing a
  `#+NAME:` that collides with a heading, a checkbox list and a source block) and a two-chapter book
  (one chapter with two sections, a title page with a date). The one-document nav came out as
  `document.xhtml#为什么有效 → document.xhtml#想起来的次数`, the collection's as
  `chapter-1.xhtml#记忆`, `chapter-1.xhtml#遗忘` under `chapter-1.xhtml`.
* `pnpm verify` — the whole gate.
