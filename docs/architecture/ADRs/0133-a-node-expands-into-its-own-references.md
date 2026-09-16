# ADR-0133: A Node Expands Into Its Own References

* **Status**: Accepted — the gap it named as "walking further than one hop" is closed by
  [ADR-0138](0138-following-a-link-is-not-taking-one.md) (the panel follows a row, one node at a
  time); the rejection of a card that unfolds in place stands, for the reason it gives
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (product call: **orgmode 本身的引用也应该在工作台里可选的展开来** —
  the references Org already carries should be expandable in the workbench, on demand)
* **Scope**: `apps/web` (`features/clusters/model/cluster-neighbours.ts` (new),
  `components/ClusterNeighbourPanel.tsx` (new), `components/ClusterCanvas.tsx`,
  `pages/ClusterBoardPage.tsx`, `features/clusters/model/cluster-gather.ts`);
  `F-OE-013` (the workbench), `F-OE-009` (the link graph);
  `ADR-0132` (the board holds the references), `ADR-0129` (a take writes the reference),
  `ADR-0131` (the section a take lands in), `ADR-0061` (the line a backlink is on),
  `ADR-0124` (a thing opens where it is read), `ADR-0002`

## Context

`ADR-0132` put the workbench's membership in the **board's own text** and left one way
in: a name query (`ADR-0126`'s `cluster:`), which finds documents by a tag namespace or by
the note a cluster is named after. But the documents already on the board have references
of their own — an Org document says what it points at, in the syntax this whole application
is built on — and that is where the next material usually comes from. You put a source on
the board, read it, and it names three more.

That graph was being read already, for a different purpose: the canvas draws the links
among the documents it holds (`ADR-0128`) and the board page reads each material's
`referencesFrom` to do it. What was missing was a way for the **user** to see one node's
neighbourhood and act on it.

The user asked for exactly that: the references Org itself carries should be expandable in
the workbench, on demand rather than automatically.

## Decision

### 1. Expanding a node reads its own links, and stores nothing

Two directions of the one graph (`F-OE-009`), the same two calls the note page's link
panels make: `referencesFrom` — what this document's own text names — and `backlinksFor` —
what names it. Read when a card is expanded, thrown away when it is closed. No new syntax,
no derived store, nothing to keep in step (`ADR-0002`).

### 2. The neighbourhood is a panel beside the canvas, not a taller card

`ADR-0124`'s rule, applied to the other surface that reads rows: a thing opens where it is
read, in a column. A card that grew to fit a list would cover the cards under it — a canvas
has fixed positions and no reflow — and a row needs room for the sentence the link is in.

### 3. A neighbour is a row with the sentence it came from

The label, the context line, and whether it is already on the board. The context is drawn
by the reading surface rather than printed as written, which is the defect `ADR-0061`
recorded once already (a row showing `[[orgdown://note/周回顾][周回顾]]` is showing the file
rather than the writing). A neighbour that is **already** a card keeps its row and says
`已经在工作台上`: hiding it would look like a link that went nowhere.

### 4. Taking is the same take as gathering

One row, or 全部收到 for a direction, writes references into the **board** — `ADR-0129`'s
insert, at the section the gathering row is pointed at (`ADR-0131`), one write for the whole
group so it is one `Cmd+Z` (`ADR-0016`). Nothing reaches the canvas that the board does not
say, and nothing reaches the documents being cited: a take edits the board and nothing else.

### 5. A card's own controls are reachable, because the canvas finishes their clicks

The expand control is a button **on** a card, and a card cancels `pointerdown` so that
dragging works — which is also why the browser never fires the `click` such a control would
live on (`ADR-0131` §6, where the same cause made every link on a card dead). The tap
handling therefore finishes a control's click as well as a link's navigation. Without it the
control would be as dead as the links were; with it, the canvas's own buttons work the way
the rest of the interface does.

## Consequences

* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset):
  expanding 间隔重复 on the board of 技术调研 gives **它引用的 1** (周回顾, already on the
  canvas) and **引用它的 5** — 复盘（第二周） and 读完了那一章 offer 收到文末, while 周回顾,
  技术调研 (the board) and 技术调研报告 (the output) say 已经在工作台上. Taking
  复盘（第二周） adds its card and an edge, and the reference appears at the foot of the
  board's own file.
* **The label follows the file, and the probe showed it**: because the take went to 文末 and
  the board's last heading is `* 还没读的`, the new card reads `归在「还没读的」`. That is the
  honest reading of the text the write produced (`ADR-0131`'s rule, unchanged) — and it is
  the same line a person would move by hand if they meant it to be filed elsewhere.
* A workbench now grows along the graph the user already wrote, without inventing a relation
  language: the sources' own citations are one click from being on the board.
* **Named, not hidden**: a card that unfolds **in place** (a taller card on the canvas) is not
  in this slice; neither is a preview of a neighbour before it is opened, more than one
  expanded card at a time (one panel), walking further than one hop, or naming the relation a
  neighbour arrived by (支持/反驳 is prose around a link, `ADR-0128`).

## Alternatives considered

* **Unfolding the card itself** (the card grows to hold the list). Rejected: the canvas has no
  reflow, so an expanded card lies on top of the cards below it, and a row with a sentence
  needs a column rather than 288 pixels.
* **Writing every neighbour onto the board as soon as it is expanded.** Rejected: expanding is
  *looking*, taking is *deciding* — the split `ADR-0126` (find) and `ADR-0129` (take) already
  make, and the one that keeps a workbench curated rather than filled.
* **A "related" relation with its own syntax or query field.** Rejected for the reason
  `ADR-0128` gave: Org already has the link, and a second relation language would be a second
  thing to keep in step with the text.
* **A modal picker of neighbours.** Rejected: it hides the canvas the decision is being made
  against, which is the same reason the task list opens a panel (`ADR-0124`).
* **Reading the neighbourhood when the board loads, for every card.** Rejected: it is one read
  per document for something nobody asked to see, on the surface where a workbench of thirty
  materials already reads everything on it.

## Compliance

* `apps/web/src/features/clusters/model/cluster-neighbours.test.ts` — a note's address and an
  entry's address, a neighbour that is already on the canvas keeping its row and saying so,
  the sentence travelling with it (`ADR-0061`), and `takable` offering only what a take would
  actually write.
* `apps/web/src/features/clusters/model/cluster-gather.test.ts` — `insertReferences` writes a
  group in one block, in the order given, and does nothing for an empty group.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — expanding a card shows what it cites, taking
  the neighbour writes the reference into the board, and the card follows. The test dispatches
  pointer events with no click, because jsdom does not suppress the click the way a browser
  does — with a `userEvent.click` the toggle fires twice, which is the same fact from the other
  side.
* Measured on the running application: the numbers in Consequences, with the board and the
  expanded panel screenshotted.
* `pnpm verify` — the whole gate.
