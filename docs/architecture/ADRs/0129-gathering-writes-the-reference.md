# ADR-0129: Gathering Writes the Reference

* **Status**: Accepted — what it writes into is the **board**, not the deliverable
  ([ADR-0132](0132-the-workbench-holds-the-references.md)); the alternative it deferred
  (**writing the reference at the caret**) is
  taken up by [ADR-0131](0131-a-material-is-used-where-the-sentence-is.md), which is what its
  own note said would have to happen first ("the canvas can show *where* in the document a
  material is used")
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/clusters/model/cluster-gather.ts`,
  `pages/ClusterBoardPage.tsx`); `F-OE-013`, `F-OE-009` (references), `F-OE-016` (undo);
  `ADR-0126` (a name finds), `ADR-0127` (the deliverable's text says what it uses),
  `ADR-0002`, `ADR-0036`

## Context

The two halves of a cluster meet at one question: **the name found something — how does it get
onto the workbench?** `ADR-0126` made a name the way to *find* candidates; `ADR-0127` made the
deliverable's own citations the material list, and said in as many words that there is no
"add to cluster" button, because a membership list beside the text would be a second source of
truth.

What was left to the user was to write `[[orgdown://note/<slug>][标题]]` by hand, from memory, in
another tab. That is the syntax of *our* addressing scheme, not the user's thought, and asking
them to type it — while the candidates are already on screen — is the kind of friction the
product is supposed to remove. The tension with `ADR-0127` is only apparent and it is worth
settling in writing: what that record rejected is a membership list **beside** the text, not a
control that writes text.

## Decision

### 1. The workbench has a gathering row

Below its header, above the canvas: a name (defaulting to the deliverable's own name, editable),
and one chip per candidate the name finds that the canvas does not already hold — the same
`cluster:` question `ADR-0126` defined, minus what is already a card.

### 2. Taking a candidate writes a labelled reference into the deliverable

One action per chip. It appends **one line** to the deliverable's body:

```org
- [[orgdown://note/资料][资料]]
- [[orgdown://journal/entry-1][记一句]]
```

An ordinary list item with the ordinary reference (`F-OE-009`), saved through the note
repository, so the write is one `Cmd+Z` like every other edit (`ADR-0016`), and the document
stays readable by Emacs. The label is what a reader recognises: the note's title, or the
entry's first line (falling back to the id when there is nothing to read).

### 3. It adds, and never edits

A blank line separates the new reference from what was there; a body that does not end in one
gets one. A reference appended to the tail of a paragraph would change what that paragraph says,
and `ADR-0002`'s rule for this application is that a write touches only what it owns.

### 4. The deliverable is never its own candidate

A note can carry the very tag its own workbench gathers by — the deliverable's name is the tag
people write — and the name then matches the deliverable itself. A card of the note inside the
note is a loop, and taking it would write a self-reference into the text. The candidate list
excludes the deliverable, and a self-citation found in the text is filtered out of the materials
for the same reason.

### 5. Nothing else changes: the canvas is still derived

The chip does not put a card on a canvas; it edits the text, and the card appears because the
text changed. `ADR-0127`'s rule stands: what the user gathers is a **citation in the document
that will leave the application**, and the line on the canvas remains that sentence drawn.

## Consequences

* The user never has to know the reference syntax. The path from "this name has more material"
  to "it is on my workbench" is one click, and the result is a real citation in the output
  document rather than a card that exists only on a canvas.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset), the
  workbench of 周回顾: the gathering row names 方法, offers four candidates
  (开始之前 / 顺手记一句 / 通勤路上想到的 / 上个项目的收尾复盘), and taking 开始之前 removes it from the
  list, adds the card, and adds the edge `output->note:开始之前` — while 间隔重复 and its two edges
  stay where they were.
* **A defect the probe found, and it would have shipped**: the first version offered the
  **deliverable itself** as a candidate (its own tag matched its own workbench), and taking it
  wrote `[[orgdown://note/周回顾]]` inside 周回顾 — a self-citation, a duplicate card, and a
  confused edge set. Decision 4 is the fix, with a test.
* Undo is the ordinary one, and it is honest about the scope: `Cmd+Z` removes the reference from
  the document, and the card leaves with it.
* **Named, not hidden**: the gathered line is a plain reference with no note about *why* it was
  gathered (the position in a section the user chose is the context, `ADR-0004`-style), and
  dragging candidates onto the canvas — placing a card where you want it as you gather — is not
  in this slice.

## Alternatives considered

* **Auto-gather everything the name finds.** Rejected: a canvas is curated. The name is how you
  find; the citation is how you decide.
* **A membership list in the layout file** (candidates the user took, kept beside the
  workspace). Rejected on `ADR-0002`'s test — deleting that file would lose the fact that the
  material is used — and it is the store `ADR-0127` refused.
* **A `#+BEGIN_CLUSTER` block listing members.** Rejected for the reason `ADR-0127` gave for
  edges: it invents syntax, and it puts the citation somewhere other than the prose that uses it.
* **Writing the reference at the caret** (so the user controls the section). Rejected for now:
  the workbench has no caret, and a list appended to the body is a section the user can move. The
  alternative becomes right when the canvas can show *where* in the document a material is used.
* **Dragging the chip onto the canvas.** Rejected for this slice: it would mean a card may be
  placed before it is cited, which is the un-cited card this model cannot represent honestly.
* **A picker dialog instead of a row.** Rejected: a row of chips is what a short list wants, and
  a dialog for four names is a modal nobody needed.

## Compliance

* `apps/web/src/features/clusters/model/cluster-gather.test.ts` — the line a take writes for a
  note and for an entry, the fallback label, the blank line before the new reference, an empty
  body, and the candidate filter.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — taking a candidate writes
  `- [[orgdown://note/补充资料][补充资料]]` into the note's file and the card appears on the canvas;
  a workbench whose own note carries the name it gathers by offers nothing.
* Measured on the running application: the numbers in Consequences, with the workbench
  screenshotted after a take.
* `pnpm verify` — the whole gate.
