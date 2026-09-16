# ADR-0046: The Document Is Grouped in Core

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/structure.ts`, `org/edit.ts`),
  `apps/web` (`shared/components/OrgText.tsx`); `F-OE-003`, `F-OE-004`;
  `ADR-0002`, `ADR-0010`, `ADR-0018`, `ADR-0044`, `ADR-0045`;
  proposal: `docs/design/org-markup-rendering.md` §4 (S2)

## Context

The survey that started this line of work asked why the same Org file reads so
much better in Logseq, and answered: because they render, and we coloured. The
reading surface here drew a table as a row of pipes, a list as dashes, and a
quote as `#+BEGIN_QUOTE`, and the reason it did was structural — the renderer
walked *lines*, and nothing in the codebase said what a table *is* except the
exporter's own state machine.

`docs/design/org-markup-rendering.md` called the fix `S2`: lift the grouping into
core and let each host draw from it. This record is that decision for the
grouping itself, and the reading surface is its first host.

## Decision

### 1. One module says what a block is

`packages/orgdown-core/src/org/structure.ts` groups text into `blank`,
`paragraph`, `table`, `block` and `drawer` runs. It decides nothing about
appearance and invents no syntax: a table is lines `tableCells` accepts, a drawer
is what `findDrawers` found, a block is `#+BEGIN_…`/`#+END_…`. `listItemOf` — the
prefix the editor already continues on Enter — is exported from `org/edit.ts` for
the same reason: a bullet is a *line-level fact*, and there was already a rule for
it.

Everything a reader needs stays attached: every block carries its `start` and
`end` **line numbers**, because callers act on lines. A checkbox is toggled by
line index, a link lands on one, and a block reference names one.

### 2. The reading surface draws from it

`OrgText` walks blocks instead of lines:

* **lists** lose the dash and gain a bullet, with ordered markers kept and the
  written indentation preserved, so nesting still reads as nesting;
* **tables** are tables, with the row above the rule as the header (Org's own
  convention) and the alignments Org wrote in the rule;
* **quotes** are quotes, and **source and example blocks** are code;
* everything else — prose, drawers, an unknown block — is the lines as they are
  written.

Line indices survive the walk, so everything the surface already did — toggling a
checkbox, opening a link, marking the line a reference landed on — still works.

### 3. A checkbox is drawn by one component, wherever it appears

A task can be found two ways now: as a token on a line, or as the parsed marker
of a list item whose dash was replaced by a bullet. Both draw
`CheckboxControl` — one control, with one rule for what happens when nobody is
listening (the characters stay characters, because a control that cannot act
invites a click that does nothing).

### 4. What is deliberately not converged yet

The **exporter** keeps its own walk. Its renderer also handles footnotes,
captions, `#+NAME:` and inline labels, and rewriting it to consume this grouping
is a change to the output of a document people may have already exported; it gets
its own record rather than riding along with this one.

The **editor** still shows a table as source. Drawing it needs a block-level
widget — a replacement spanning whole lines — which is the next slice of `L2` in
`docs/design/obsidian-alignment.md`.

## Consequences

* A journal entry with a table, a list and a quote now reads like a document
  rather than like a file.
* "What is a table" has one answer, in one module, shared by the reading surface
  today and by anything else that needs to group later.
* The unclosed-block rule is Org's: a `#+BEGIN_QUOTE` with no end runs to the end
  of the file rather than quietly becoming prose.
* `OrgText` grew a block walk. Its per-line pieces were split so a table cell can
  use the same inline renderer a line uses — a `<div>` inside a `<td>` would have
  been a cell containing a block.

## Alternatives considered

* **Group in the web layer.** Rejected: that is the second answer to "what is a
  table", and the exporter would be the third.
* **Render the exported HTML into the reading surface.** Rejected: it drops
  checkbox toggling, attachment components and reference navigation — the
  interactive parts.
* **Keep the dash as text and only change the colour.** Rejected: it is what the
  surface did, and it is the complaint this whole line of work started from.
* **Rewrite the exporter's walk at the same time.** Rejected for now, for the
  reason in §4: same idea, different blast radius.

## Compliance

* `packages/orgdown-core/src/org/structure.test.ts` — every line covered exactly
  once; a list stays inside its paragraph; a table is one block with its
  alignments; a block ends at its own marker; an unclosed block runs to the end;
  a drawer keeps its name and whether it was closed; a pipe in prose is not a
  table.
* `packages/orgdown-core/src/org/edit.test.ts` — `listItemOf` reads marker, depth
  and checkbox state, and leaves prose, headlines and a bare dash alone.
* `apps/web/src/shared/components/OrgText.test.tsx` — lists become bullets,
  ordered lists keep their numbers, a table is a table with a header, quotes and
  source blocks lose their markers, and a tag inside a cell is still a tag.
* `apps/web/src/pages/JournalPage.test.tsx`, `NotesPage.test.tsx` — ticking a
  checkbox in the reading surface still writes to the file.
