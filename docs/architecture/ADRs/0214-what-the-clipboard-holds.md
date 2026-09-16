# ADR-0214: What the Clipboard Holds

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `ADR-0212` named for itself:
  "there is no 'copy' for a table or a quotation … those are the shapes that
  would need their own decision about what the clipboard should hold")
* **Scope**: `apps/web/src/shared/components/CopyButton.tsx`, `CodeBlock.tsx`,
  `OrgTable.tsx`, `OrgText.tsx`, `CopyButton.test.tsx`,
  `scripts/code-copy-probe.mjs`; `ADR-0212` (the button on a code block),
  `ADR-0064` (code is drawn as code)

## Context

`ADR-0212` gave a code block a copy button and said what it was *not* doing: a
table and a quotation have shapes of their own, and "what should the clipboard
hold" is a question each of them has to answer. It was a boundary, not an
oversight — copying a table as the drawn page carries borders and alignment into
a spreadsheet, and copying a quotation as the drawn frame carries this
application's furniture into somebody's document.

## Decision

### 1. One button, three shapes

The clipboard behaviour moves into `CopyButton` — write the text, say 已复制 for
two seconds, and refuse to claim success when there is no clipboard to write to
(`ADR-0212`'s rules, now in one place) — and each shape decides **what the text
is**:

| Shape | The clipboard holds | Why |
| :--- | :--- | :--- |
| a code block | the block's own lines | it is going to be run somewhere else |
| a table | **tab-separated values**, every row | that is what a spreadsheet and a word processor paste *as a table* |
| a quotation | the quoted lines, without `#+BEGIN_QUOTE` | what is being taken away is the words somebody quoted |

The drawing never travels: no colour, no borders, no alignment, no markers.

### 2. The button is named for what it copies

`复制这段代码` / `复制这张表` / `复制这段引用`, and `已复制…` after — built from a
noun the caller passes, so the label reads like the sentence a person would say
and a reader who cannot see the tick still knows what happened.

## Consequences

* A table can leave the application as a table, which is the only way a
  spreadsheet gets one without retyping it.
* Three surfaces now share one behaviour: the "two seconds" and the honesty about
  a missing clipboard cannot drift apart.
* Nothing about how any of them *looks* changes, apart from a button in the
  corner.

### Named, not hidden

* **A table copies every row, header included, as the file writes them.** Column
  widths, alignment and the `|----+----|` rule are the drawing, and the rule is
  not a row.
* **There is still no copy for a *list* or a *paragraph*.** Selecting text is the
  browser's, and those shapes have no boundaries a person cannot already drag.
* **No keyboard shortcut** (`ADR-0212`): "the nearest block" is a question with
  more than one answer on a page with a table and a snippet, and the button is
  where the answer is visible.
* **The clipboard is still the browser's**; nothing here writes a file, and the
  desktop shell's clipboard is the system one.

## Alternatives considered

* **Copy a table as Markdown or as HTML.** Rejected: HTML carries the drawing and
  Markdown cannot express a merged or aligned table; TSV is what the consumers
  people actually use (Excel, Numbers, Word, Google Sheets) treat as a table when
  pasted.
* **Copy a quotation with its `#+BEGIN_QUOTE` markers.** Rejected: the markers are
  Org's spelling of "this is a quotation", and the place it is being pasted has
  its own.
* **Copy the drawn page for everything** (a rich-text copy). Rejected: the reader
  wants the characters; styling is this application's own.
* **A button per shape with its own logic.** Rejected: the failure modes are
  identical (a missing clipboard, a forgotten reset) and would drift.
* **A "copy as Markdown" menu.** Rejected for now: a menu of formats on every
  block is a decision the reader has to make before taking something out, and the
  common case is one.

## Compliance

* `apps/web/src/shared/components/CopyButton.test.tsx` — the shared behaviour:
  the exact text is written, 已复制 is announced, and a missing clipboard is not
  reported as success.
* `node scripts/ui-probe.mjs scripts/code-copy-probe.mjs --seed demo` — one entry
  with all three shapes, read back from the clipboard: the code block character
  for character, the table as `甲\t乙\n1\t2`, and the quotation as its two lines
  without the markers. **Copying a table with spaces between the cells fails the
  probe** ("表格复制出来的不是制表符分隔的值").
* `pnpm verify` — the whole gate, which packages and checks the application.
