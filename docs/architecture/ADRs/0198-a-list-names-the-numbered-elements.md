# ADR-0198: A List Names the Elements Org Numbers

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0155` recorded as
  "`#+TOC: tables`/`listings` 不近似")
* **Scope**: `packages/orgdown-export/src/toc.ts` (`captionedElements`,
  `captionedListHtml`, `captionedRowText`, `captionedListTitle`, `TocRequest`),
  `html.ts`, `markdown.ts`, `docx.ts`, `scripts/toc-tables-probe.mjs`;
  `ADR-0155` (`#+TOC:`), `ADR-0018` (`#+NAME:`), `ADR-0118` (an anchor or no
  row), `ADR-0190` (measure Org, do not guess)

## Context

Org's `#+TOC:` keyword asks for one of three lists:

```org
#+TOC: headlines 2
#+TOC: tables
#+TOC: listings
```

`ADR-0155` implemented the first and refused the other two by name, on the
grounds that a list of tables is a different list and guessing would write the
wrong document. Refusing was the right call while the rule was unknown — and the
rule *was* unknown: "which table is `Table 1`" is not answered exactly by the
manual, it is answered by what the program prints.

So the first thing this record did was **measure** it, against the same Emacs
31.1 / Org 9.8.7 the `#+INCLUDE:` parameters were measured with (`ADR-0190`):

| Written | Org 9.8.7 |
| :--- | :--- |
| `#+CAPTION:` above a table | numbered, listed |
| `#+NAME:` above a table, no caption | **not** numbered, **not** listed |
| caption and name | numbered, listed, and the row links to it |
| no caption, no name | neither |
| a captioned table in the next section | the number keeps counting (`Table 2`) |
| `#+TOC: tables` written above every section | one list, naming the whole document |
| `#+TOC: tables 2` | the number is read and ignored |
| `#+CAPTION:` above a `src` block | a *listing*: `Listing 1: …` |
| `#+CAPTION:` above an `example` block | **not** numbered, **not** listed |

Two of those are surprising enough to write down twice: the number comes from
**having a caption** rather than from being the *n*-th table (a document whose
first table is named-only still calls its second table `Table 1`), and the count
runs through the document rather than restarting at each section.

## Decision

### 1. One derivation, in `toc.ts`

`captionedElements(text)` walks the blocks core already groups
(`documentBlocks`, `ADR-0063`) and answers with one row per element that carries
a caption: its kind (`table` | `listing`), its ordinal **among the captioned
elements of that kind**, the caption as written, and the `#+NAME:` it carries or
`null`.

It is the only place that counts. The renderers ask it for rows rather than
counting for themselves, for the reason `ADR-0179` and `ADR-0118` both record:
two implementations of one rule is how a list and the document it describes
start disagreeing.

### 2. The row is the number and the caption; the link follows the address

A row reads `表格 1: 训练记录` / `代码 1: 一段代码`. The labels are Chinese
because this application's lists are (`目录`, since `ADR-0155`); Org prints
`Table`/`Listing` in every language, and what has to agree is **which element
gets which number** — which is what the parity test compares.

A row is a link **when the element has an address** — a `#+NAME:`, which is the
id the element already carries in every backend (`ADR-0018`). Org leaves its own
caption-only table unlinked for the same reason this application leaves its own
rows unlinked: a row that lands nowhere is worse than a row that is only a name
(`ADR-0118`).

### 3. Each backend draws the list its own way

* **HTML** (and therefore every EPUB chapter and the share page, which render
  through the same `orgToHtml`): `<nav class="toc tables"><h2>表格</h2><ol>…`,
  the shape the headline list already has.
* **Markdown**: `### 表格` and one `- [表格 1: …](#名字)` line per row, linking to
  the anchor the `#+NAME:` line already becomes in this renderer.
* **Word**: two paragraphs — the heading and a row per element — as **text**.
  A Word bookmark here lives on a paragraph, and a table is not one; naming the
  gap is the honest version, and it is registered below.

`#+TOC:` stays "the one file keyword that asks for content": a document that
writes it gets its list where the line stands, and a document that asks for a
list with nothing in it gets `''` rather than an empty heading.

## Consequences

* A document whose tables are captioned can now carry a list of them, in all
  four export targets, in the place the author wrote the keyword.
* The counting rule is pinned to a program rather than to a description: change
  the rule and `toc.org-parity.test.ts` fails against a real Emacs on the
  machine.
* Nothing about a document without a `#+TOC: tables`/`listings` line changes —
  the derivation is consulted only when the keyword asks.

### Named, not hidden

* **The number is not written into the body.** Org prints `Table 1:` in front of
  the caption itself, in every backend, whether or not any `#+TOC:` line exists.
  Doing that here would change every exported document that already had a
  caption — a body-wide change made to please one list, and a decision about how
  this application renders captions rather than about lists. It is left alone
  deliberately, and the row carries the number.
* **Word's rows do not link.** Word bookmarks in this exporter are paragraph
  marks (`ADR-0118`); pointing a row at a bookmark that does not exist would be
  the failure that rule exists to prevent. A bookmark that wraps a table is a
  change to how tables are written into WordprocessingML, and it is not this
  record's.
* **A caption that stands over prose numbers nothing.** `#+CAPTION: x` followed
  by a paragraph is still drawn as its own line (`ADR-0155`), and it does not
  number anything — which is what Org does too, and what the scanner's "anything
  else is content" branch encodes.
* **`figures` is still refused.** Org has no such word; a keyword this
  application does not understand stays dropped with the other metadata rather
  than being approximated into a list of the wrong things.
* **A book-wide list of tables is not built.** The list is per document, where
  the line stands. One list over all the chapters of a book is a book-level
  feature, the same gap `C8` names for books by folder.

## Alternatives considered

* **Keep refusing, and say so in the export.** Rejected: `ADR-0155` refused
  because the rule was unknown. It is known now, it is cheap, and a document
  that asks for a list of its tables is asking for something Org's own readers
  expect to find.
* **Number every table** (the ordinal of all tables, captioned or not).
  Rejected: measured against Emacs, that is simply not what Org does — a named
  table with no caption does not consume a number, and a list built on the other
  rule would disagree with the document the user opens in Emacs.
* **Restart the count in each section.** Rejected: also measured, and also not
  what Org does; the list is the document's.
* **Write the number into the captions too, for parity.** Rejected for now: it
  changes every existing export of a captioned table, and it is a caption
  decision rather than a `#+TOC:` decision. Named above, so it is a choice and
  not an oversight.
* **Count `example` blocks as listings.** Rejected: Org 9.8.7 does not number
  them. The manual suggests otherwise, which is exactly why the rule was
  measured rather than read.
* **Let each renderer count for itself.** Rejected for `ADR-0179`'s reason: a
  heading list, a table list and a Word row that disagree about "the second one"
  are three answers to one question.
* **Make the row link to a generated id when the element has no name.**
  Rejected: an id invented by the exporter is an address the author cannot write
  down, and Org's own output leaves exactly these rows unlinked.

## Compliance

* `packages/orgdown-export/src/toc.org-parity.test.ts` — the same document read
  by Emacs 31.1 (`ox-html`): the rows of `list-of-tables` and
  `list-of-listings`, compared with ours after translating the label. Skipped
  when `emacs` is not on `PATH`, like the `#+INCLUDE:` parity test.
* `packages/orgdown-export/src/html.test.ts` — which elements are listed, which
  rows link, cross-section numbering, an uncaptioned table keeping `1` for the
  next one, `listings` against `example`, an empty list saying nothing, and an
  unknown word still being refused (**removing the non-headline branch fails
  five of them**).
* `packages/orgdown-export/src/markdown.test.ts` — the rows, the anchor a linked
  row points at, and that a document with no captioned element is unchanged.
* `packages/orgdown-export/src/docx.test.ts` — the rows arrive as text, and the
  keyword is not dropped with the metadata.
* `node scripts/ui-probe.mjs scripts/toc-tables-probe.mjs --seed demo` — a real
  browser, a real note, a real export: both lists in the downloaded HTML, the
  numbered rows, the linked row's `#训练` landing on `<table id="训练">`, and the
  captioned table in the list while the named-and-uncaptioned one is not
  (**with the non-headline branch removed the probe fails with "表格那一份没有这一行"**).
* `pnpm verify` — the whole gate, which packages and checks the application.
