# ADR-0200: A Name Is a Place in Word Too

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0198` recorded: "Word's
  rows do not link")
* **Scope**: `packages/orgdown-export/src/docx.ts` (`bookmarks`,
  `elementLineOf`, `renderableLine`, `tableXml`, `captionedBlocks`),
  `scripts/word-bookmark-probe.mjs`; `ADR-0018` (a named block is addressable),
  `ADR-0118` (a heading is a place, `bookmarkName`), `ADR-0155` (the contents
  list), `ADR-0198` (the two other lists)

## Context

`ADR-0155` gave every heading a Word bookmark, so the contents list could be
rows a reader follows. `ADR-0198` then added the two other lists Org knows —
`#+TOC: tables` and `#+TOC: listings` — and had to write their rows as **plain
text**: the elements they name are a table and a source block, neither of which
carried a bookmark, and a row pointing at a bookmark Word does not have is the
link that goes nowhere that `ADR-0118` exists to prevent.

The same paragraph of that record is the reason this one exists: the other three
backends link those rows, and Word is where a document is handed to somebody
else. A list that reads "表格 1: 训练记录" in a file the reader has to scroll to
find is a list that only looks like one.

## Decision

### 1. Every address is a place, in Word as everywhere else

`ADR-0018` says a `#+NAME:` block is addressable, and Word already agreed about
headings. The bookmark map is therefore built from **both** pools — the headings
`sectionAnchors` reports and the blocks `namedBlocks` reports — assigned in
document order from one namespace, so the same document always produces the same
bookmarks and a collision takes the `_2` suffix rather than quietly stealing a
name.

### 2. The element's own line, not the keyword's

`namedBlocks` reports the line *after* `#+NAME:`, which may be blank or another
keyword belonging to the same element (`#+CAPTION:` above a table). The bookmark
is placed at the element's first real line, found by skipping blanks and
affiliated keywords; and an element the renderer would not draw — a `#+NAME:`
with nothing under it, an empty `#+BEGIN_SRC`/`#+END_SRC` — gets no bookmark at
all. A bookmark that nothing can land on is the same failure as a row that goes
nowhere, one layer down.

### 3. It rides on a paragraph

The bookmark is written where this exporter already knows how: on the first
paragraph of the element. For a table that is the first cell's paragraph; for a
source block or a quote, its first line; for prose, the paragraph the name stands
above. Word can also bookmark a span of block-level content, but a paragraph mark
is the shape already in this file, and a reader sent to a table lands inside it
either way.

## Consequences

* Both lists are now rows a reader follows in all four export targets, and every
  named block is a place Word's cross-references can reach — which is what
  `ADR-0018` promised to the other backends and this one had not kept.
* Nothing else about a Word export changes: a document with no names is
  byte-for-byte what it was, and a heading's bookmark is the same bookmark.
* The rule that decides *whether* a row links is unchanged: an element with an
  address links, one without does not (`ADR-0198`).

### Named, not hidden

* **`((名字))` in the text is still plain text.** An inline reference to a named
  block becomes a link in HTML and Markdown; in Word it is copied as the words the
  author wrote, because `runsOf` refuses link targets that are not URLs. Now that
  the bookmark exists, that is a small change to one function and a separate
  decision about what a block reference means in a word processor — registered
  here rather than half-done.
* **A bookmark does not make Word's navigation pane show the element.** The pane
  reads paragraph styles; a table is not a heading, and inventing a heading style
  for it would put "表格 1: 训练记录" in somebody's outline.
* **The `_2` suffix can differ from HTML's rule.** In HTML a written name beats a
  derived heading anchor, and the heading is left without an id; in Word both
  places exist and the second one is renamed. That is deliberate — a Word file
  has no "one namespace" to spend — and the rows follow the map, so each link
  lands where it says.

## Alternatives considered

* **Bookmark the table at the body level, spanning the whole `w:tbl`.** Rejected
  for now: this exporter writes bookmarks on paragraphs, a table is not one, and
  the shape Word writes for block-level bookmarks is not something this
  repository can validate as carefully as it can validate a paragraph mark
  (`ADR-0002`'s spirit: write what you can check).
* **Bookmark only the two lists' targets** (captioned tables and source blocks).
  Rejected: `ADR-0018` does not distinguish them, and a named paragraph that is
  addressable in three backends and not in the fourth is the same defect this
  record is about.
* **Drop the row's link and keep saying so in the export.** Rejected: it is a
  file, and the other three backends already link the row; a reader cannot act on
  a sentence inside a document.
* **Let LibreOffice or Word convert the file after the fact.** Rejected: a second
  program between the document and the reader, and a conversion nobody can test
  in `pnpm verify`.
* **Number the rows in the table itself** (Org prints `Table 1:` over the
  caption). Rejected for the reason `ADR-0198` records: that is a caption
  decision, not a list decision.

## Compliance

* `packages/orgdown-export/src/docx.test.ts` — a named captioned table's row is a
  `w:hyperlink w:anchor` and the table carries that bookmark; the same for a
  named source block's listing row; a name with no address keeps its row and
  gets no link; a named paragraph is a place; a name with nothing under it is not
  (**removing the named-block bookmarks fails four of these**).
* `node scripts/ui-probe.mjs scripts/word-bookmark-probe.mjs --seed demo` — a real
  browser, a real note, a real export: both lists' rows are links with a matching
  bookmark, the unnamed table's row is not, and **LibreOffice** converts the file
  and writes the anchors and the two `href="#…"` links, which is a word
  processor's own answer rather than this repository's. **With the named-block
  bookmarks removed the probe fails** ("「表格 1: 训练记录」不是一条链接").
* `pnpm verify` — the whole gate, which packages and checks the application.
