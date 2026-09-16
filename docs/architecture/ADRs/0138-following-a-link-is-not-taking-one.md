# ADR-0138: Following a Link Is Not Taking One

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the remainder of `ADR-0133`'s "named, not hidden": 走两跳 /
  neighbour preview)
* **Scope**: `apps/web` (`features/clusters/model/cluster-neighbours.ts`,
  `components/ClusterNeighbourPanel.tsx`, `pages/ClusterBoardPage.tsx`);
  `F-OE-013` (the workbench), `F-OE-009` (the link graph);
  `ADR-0133` (the panel), `ADR-0056` (hover previews), `ADR-0132` (the board holds the
  references), `ADR-0129` (a take writes the reference)

## Context

`ADR-0133` made a card's own references visible beside the canvas, and named three things it was
not doing: a card that unfolds **in place** (rejected there, and still rejected — a canvas has no
reflow, so a taller card lies on top of the cards below it), more than one expanded card at a
time, and **walking further than one hop**.

The hole that leaves is the one a graph always leaves: the interesting document is usually two
links away. You put a source on the board, it cites three things, and one of *those* cites the
thing you were actually looking for. With one hop, the only way onward was to open the document,
find the link in the text, and come back — which is precisely the navigation this surface exists
to remove.

There was a second, quieter gap in the same panel: its rows were links like every other link in
the application, but they were **not marked for the window's hover preview** (`ADR-0056`), so the
one place where a reader is deciding whether a document is worth opening was the one place that
would not show them what was inside it.

## Decision

### 1. The panel walks, one node at a time, in one column

Every row gets one small control beside it: 顺着这条看下去. It moves **the panel** to that
document — its own two directions, its own sentence — and does nothing else. Following a chain is
how a person reads a graph; a second column per hop would be a stack of panels instead of a way
through the material, and a panel that opened a *window* per hop would be the application
navigating for them.

Two hops are therefore not a feature: they are the second press.

### 2. What is being read is a document, not a card

The page's state is `{ kind, id, title }` — the document the panel is reading — rather than the
card key `ADR-0133` used. That is what lets the panel follow something that is **not on the
board**, and it is also what keeps two different things from looking alike:

* the canvas highlights a card **only when the document being read is that card**; following a
  neighbour that is not on the board highlights nothing, because there is no card to point at;
* the panel says which of the two it is showing: `它自己的 [[…]] 都在这儿…` for a card, and
  **`这篇还不在工作台上：你可以顺着看，也可以把它收到文末。`** for a document that is not.
  Reading a document must never look like putting something on the board.

### 3. Following is not taking, and the row offers both

A row keeps everything it had — the label, the sentence the link is in, `收到`/`已经在工作台上` —
and gains the way onward. The order is deliberate: the *take* is what changes the workspace, and
the *follow* is what changes what you are looking at. Neither hides the other.

### 4. There is always a way back

The header carries 回到工作台 whenever the panel is not showing the board. Without it, walking
two hops into somebody else's references leaves the reader with a panel about a document they did
not choose, and the only exit would be the `×` — which closes the panel rather than going back.

### 5. Rows are links, so they get the application's one preview

Each row's label carries `data-org-link="orgdown://…"` — the attribute the window's single hover
preview layer looks for (`ADR-0056`) — so the panel gets the same card the timeline, a note and
a chat answer get, rather than a second idea of what a preview is. The reference is derived in
the model (`neighboursOf`), next to the href, so a surface that draws a row cannot forget it.

## Consequences

* **Measured on the running application** (a real browser, the `demo` dataset, the board of 技术调研):
  * one hop: the panel reads `间隔重复 的引用`, says it is on the board, highlights the 间隔重复
    card in the canvas, and every row carries its reference — `orgdown://note/周回顾`,
    `orgdown://journal/demo-2026-09-14-a`, …
  * two hops: following `复盘（第二周）` — a timeline entry that is **not** on the board — turns the
    panel into `复盘（第二周） 的引用`, adds `这篇还不在工作台上：…`, shows that entry's own
    reference (间隔重复), and the canvas highlights **nothing**;
  * 回到工作台 brings the panel back to `技术调研 的引用` with the board card highlighted again,
    and the button disappears when there is nowhere to go back to.
* The panel is now a place to *read* the graph as well as a place to collect from it, which is
  what the material on a workbench is for before anything is written.
* **Named, not hidden**: a card still does not unfold in place (the rejection in `ADR-0133` stands);
  there is still one panel at a time, and no history stack beyond 回到工作台 (a chain of ten hops
  is a chain of ten 回到工作台 presses — a breadcrumb is its own decision); a followed document
  cannot be taken *from* the panel while staying on it (taking refreshes the board, and the panel
  keeps reading what it was reading); and the rows' previews are the standard hover delay, because
  a panel is a reading surface and not an editor (`ADR-0056`).

## Alternatives considered

* **Expanding in place** (the card grows to hold its neighbours). Rejected again, for the reason
  `ADR-0133` gave: a canvas has no reflow, so the taller card covers the ones below it.
* **A second panel per hop** (a stack of columns). Rejected: the canvas is already the thing being
  read, and three columns of text beside it is a different application.
* **A breadcrumb of the path taken.** Rejected for this slice: 回到工作台 answers the question
  people actually have ("get me out of here"), and a path list is a history that has to decide
  what to do when the document it names is deleted.
* **Opening the neighbour in the tab strip instead** (which is what clicking the label already
  does). Rejected as the *only* way onward: it leaves the workbench, and the point of this surface
  is to decide about material while looking at the work.
* **Marking rows for the preview in the component** rather than deriving the reference in the
  model. Rejected: two lists would then be able to disagree about the same document's address, and
  the model is where the href is decided too.
* **Auto-following when a followed document is taken onto the board.** Rejected: the panel would
  then jump under the reader's hand at the moment they acted on it.

## Compliance

* `apps/web/src/features/clusters/model/cluster-neighbours.test.ts` — every row carries the
  `orgdown://` reference for its document (a note and an entry), beside its href and its sentence.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — the panel follows a row into a document that is
  not on the board, says so, takes nothing onto the canvas and highlights no card; 回到工作台 brings
  it back to the board and then disappears; and a tap on the same card control closes the panel.
* Measured on the running application: the numbers in Consequences, with the two-hop panel
  screenshotted.
* `pnpm verify` — the whole gate.
