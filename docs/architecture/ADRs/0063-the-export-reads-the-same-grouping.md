# ADR-0063: The Export Reads the Same Grouping

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-export/src/html.ts`; `F-OI-001`;
  `ADR-0046` (the document is grouped in core), `ADR-0052` (which blocks are code),
  `ADR-0057`/`ADR-0058` (what the reading surface draws); `docs/design/org-markup-rendering.md` §4 `S2`

## Context

`ADR-0046` moved "what is a block" into core (`documentBlocks`) so the editor and the reading
surface would answer it once. The exporter kept its own answer: `orgToHtml` walked the lines with a
small state machine — a table started where a line had pipes, a drawer where `findDrawers` said, a
block where `#+BEGIN_(SRC|QUOTE)` said — and it was the third implementation of the same rules.

`docs/design/org-markup-rendering.md` has carried that as `S2`'s remaining item since the
beginning: *"the exporter keeps its own walk"*. It is the one place where the three surfaces could
quietly drift, because nothing makes them agree — an export that disagreed with the note page would
be a document that looks right in the app and wrong in the file somebody was sent.

## Decision

### 1. Block boundaries come from core

`orgToHtml` now iterates `documentBlocks(text)` and renders one block at a time:
`blank`, `paragraph`, `table`, `block`, `drawer`. The line-level pass survives as `renderLine`, and
it is called only for the lines of a paragraph — which is exactly what a paragraph is.

Everything the exporter knows about *rendering* stays its own: footnotes with back-links,
`#+CAPTION:` carried to the element below it, `#+NAME:` ids, list tags, checkboxes, the horizontal
rule, drawers as `<section class="drawer">`. Those are things a **page** needs and a document does
not, and none of them is a question about where a block ends.

### 2. Which blocks are code comes from the same function as everywhere else

`renderBlock` asks `blockPanelOf` (`ADR-0052`) instead of matching `SRC` and `QUOTE` itself. That
is a real behaviour change, and the right one:

* `#+BEGIN_EXAMPLE` and `#+BEGIN_EXPORT` are drawn as `<pre><code>` — they are verbatim blocks, and
  the editor and the reading surface have drawn them that way since `ADR-0052`;
* `#+BEGIN_VERSE` is drawn as a `<blockquote>`, like `QUOTE`;
* an unclosed block ends where the file ends, instead of the closing marker being looked for
  forever;
* `#+BEGIN_EXPORT html` is **escaped**, not injected. Raw HTML from a note is text the user may not
  have written, and this renderer's promise is that text becomes text.

### 3. Tables are read by `tableCells` and `tableRule`, inside core's bounds

The rows, the alignments and which row is the header were already core's answers (`tableContent`
gives the reading surface the same three). What changed is only who decides where the run begins
and ends.

## Consequences

* The three surfaces now agree about structure by construction: they call the same function, so a
  future change to what a drawer is reaches the exported page without anybody remembering it.
* All 69 export tests passed **unchanged** through the rewrite, which is the evidence that this was
  a convergence and not a redesign. The four behaviour changes in §2 needed a new test, which the
  package now has (70).
* `html.ts` no longer imports `findDrawers` or `isTableRule`: the third walk is gone.
* `markdown.ts` still walks its own lines, and that is a *conversion* rather than a rendering —
  different rules for the same structure, and the next candidate rather than the same problem.
* The export keeps the features the reading surface does not have (footnotes, captions, names).
  Those are named here so that "the surfaces agree" is not claimed for things core has never
  modelled.

## Alternatives considered

* **Move footnotes, captions and names into core too**, and have `documentBlocks` describe them.
  That is where this ends, and it is a bigger decision: the reading surface would then draw
  footnotes, which it does not today, and an id is a thing only an export needs.
* **Leave the exporter alone.** It passed its tests, and every surface it disagrees with is a
  future bug report rather than a present one.
* **Have the reading surface use the exporter's HTML.** Tempting — one renderer — and it would put
  a string-building HTML renderer in the critical path of every note, with escaping and safe-URL
  rules that matter for a *published* page and are simply extra work for a local one.

## Compliance

* `packages/orgdown-export/src/html.test.ts` — a block is drawn as the panel `blockPanelOf` says:
  `EXAMPLE` is code, `VERSE` is a quotation, `EXPORT` is code and its HTML is escaped. Plus the 45
  existing cases, unchanged.
* The whole export suite (69 tests before this change, 70 after) passes, which is the convergence's
  evidence: nothing a reader could see changed except the four items in §2.
* `apps/web/src/features/journal-export/model/org-corpus.test.ts` — two corpus expectations moved
  from "any line that looks like a table" to "the tables `documentBlocks` reports", and likewise
  for drawers. A pipe inside `#+BEGIN_COMMENT`, or a `:PROPERTIES:` inside a block that was never
  closed, is the *text of that block*: the tests now ask the same question the exporter asks, which
  is the point of this ADR rather than a concession to it.
* `apps/api` renders share pages with this renderer; its suite passes unchanged.
* `pnpm verify` — the whole gate.
