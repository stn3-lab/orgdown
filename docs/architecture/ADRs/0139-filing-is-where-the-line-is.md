# ADR-0139: Filing Is Where the Line Is

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the rest of `ADR-0131`'s "named, not hidden": 拖到画布上的某一节)
* **Scope**: `apps/web` (`features/clusters/model/cluster-filing.ts` (new),
  `features/clusters/model/cluster-layout.ts`, `components/ClusterCanvas.tsx`,
  `pages/ClusterBoardPage.tsx`); `F-OE-013` (the workbench), `F-OE-009` (references);
  `ADR-0131` (a material is used where the sentence is), `ADR-0132` §6 (the card's one line),
  `ADR-0127` (positions are view state), `ADR-0137` (the canvas is a free arrangement),
  `ADR-0114` (moving a block), `ADR-0129` (gathering adds)

## Context

`ADR-0131` gave the workbench the section a material is *used* in, and gathering the ability to
put a new reference into a chosen section. What it left named was the gesture: *拖候选 chip 到画布上的某一节* —
and the honest reading of that is "the canvas should show the board's sections", because a chip
can only be dropped *onto* something.

The tempting design is a canvas with **bands**: one region per heading, a card living inside the
band its line is filed under, and dragging a card between bands moving the line. It is tempting
because it makes the structure visible. It is also wrong here, for four reasons that all follow
from records already accepted:

* a card's **position** would start meaning something about the text — and `ADR-0127` made
  positions view state that deleting loses nothing, while `ADR-0137` made the canvas a free
  arrangement with two coordinate spaces and no other model;
* **moving a card would edit the document**, so a gesture about looking at the work would be a
  write to the deliverable's own substance — and automatic layout would have to know where the
  bands are, which is the outline, which belongs to the text;
* a board with **no headings** would have nothing to drop onto, and the first thing a new
  workbench has is no headings;
* and the bands would be a *second* drawing of the outline, which the note page, the outline
  panel and the exported anchors already draw (`ADR-0060`, `ADR-0118`).

There was also a factual duplication to clear up. `ADR-0132` §6 gave a card **one** line that
said either `用在「结论」` (the output cites it) or `归在「参考资料」` (only the board files it).
Two different facts were sharing one line, so a material that was both used *and* filed could
only tell half the story.

## Decision

### 1. Sections are the outline, and the canvas is the arrangement

No bands, no drop targets made of headings. What a card's position says is where the user put it,
and nothing else. What the board's sections say is where each reference **line** is — and that is
the only thing filed, because a material is on the board because the text cites it (`ADR-0132`).

### 2. A card says where its line is filed, and that line is the control

The card's filing line — `归在「参考资料」`, or `归在文末` when the line is at the end of the board
— carries a **menu**: `打开工作台`, one row per *other* section (`移到「人物」`), and `移到文末`.
The section the line is already in is not offered, because "move it where it already is" is not a
thing to ask for.

### 3. Choosing a section moves the line, byte for byte

`moveReference(body, from, at)` cuts the one line and inserts it at the end of the target's
subtree (`insertAt`, `ADR-0131`) — the document's own primitives (`cutRange`, `insertBlockAt`,
`ADR-0114`), one write, one `Cmd+Z`, and every other line untouched in its own place.

The line comes out exactly as it went in, **including the indentation the user wrote**: a
hand-written `  - [[…]]` under a heading is still that line after the move, because the
application did not write it and does not reformat it. The only thing `cutRange` tidies is the
double blank line a removal leaves between two paragraphs.

Moving a line is not "editing the deliverable": `ADR-0129`'s *adds and never edits* is the rule
for **gathering** a new material into the board's text, and this is the editor's own move of a
line the board owns.

### 4. The card does not move

A re-file is about the document, so the canvas stays arranged exactly as the user left it. The
card's own position is the same kind of fact as the zoom (`ADR-0137`): view state beside the
workspace, never a statement about the outline.

### 5. One line per fact, which makes the card taller

`ADR-0132` §6's line is split in two:

* `用在「结论」` — the **output** cites this material, and the line links to the section that says
  so (unchanged);
* `归在「参考资料」` — where the **board** files it, and the menu above (new).

A card can now say both, which is what a material that has been written up *and* is still
organised under a heading is. The card grows from 288×148 to **288×166** for the second line; the
automatic layout uses that constant for every gap it leaves, so nothing else moves.

## Consequences

* **Measured on the running application** (a real browser, the `demo` dataset, the board of 技术调研):
  * before: every card says `归在「手上的材料」`; after opening 周回顾's menu the rows are
    `打开工作台 / 移到「要回答的问题」 / 移到「还没读的」 / 移到文末` — the section the line is already in
    is absent;
  * choosing 移到「还没读的」 moves the line and nothing else: the card now says
    `归在「还没读的」`, the other two cards are untouched, and the board's own text reads
    `手上的材料: 间隔重复, 顺手记一句` then `还没读的: … 周回顾` — the reference left the first
    section and landed under the second, in the file.
* **A defect the probe's screenshot found**: with the filing line added, the old `usage` fallback
  printed `归在「手上的材料」` **twice** on the same card — the same sentence from two rules. The
  split in decision 5 is the fix, and it is why the card's two lines are two *facts* rather than
  one fact and one fallback.
* A reference whose target no longer exists is still a line on the board, so it can still be
  re-filed — the card keeps its row and its menu (`F-OE-009`: a dangling link is the user's own
  line).
* **Named, not hidden**: there is no drag-to-section (and no bands to drag onto — decision 1);
  `由 agent 代为归档物料` is still not done (filing is a judgement about the material, and the menu
  is one click); a line cannot be re-ordered *within* its section from the canvas (the menu does
  not offer the section it is already in, so the only way to move it to the end of that same
  section is to send it away and back — re-ordering inside a section is a different interaction);
  and the filing line does not show *which* line of the board it is (`?section=` on the board
  opens the section, and the line is one line in it).

## Alternatives considered

* **Bands: a region per heading.** Rejected — see Context. It welds a free arrangement to the
  outline, makes a drag write to the document, and has nothing to draw on a board with no
  headings.
* **Dragging a card onto another card that is filed elsewhere** ("put me where that one is").
  Rejected: it is the bands idea without the drawing, and it makes a card's *position* the thing
  that decides the text.
* **A drag from the card onto the section chips of the gather row.** Rejected: the gather row is
  about *new* material, and dragging one card thirty cards up the page to file it is a longer
  gesture than a menu.
* **Adding a second control beside the expand control.** Rejected in favour of making the line
  that already states the fact the thing you can act on — one row, one meaning, and the card keeps
  the same number of affordances it had.
* **Keeping `ADR-0132` §6's single either/or line** and putting the menu on it. Rejected: the
  either/or was the bug (a used *and* filed material could only say one), and it is what printed
  the same sentence twice once filing got its own control.
* **Not offering 文末** (a board with sections but no way to take something back out of one).
  Rejected: "put it at the end for now" is how a workbench gets used before it has a shape.

## Compliance

* `apps/web/src/features/clusters/model/cluster-filing.test.ts` — a line moves down into another
  section and up into an earlier one, exactly and only (the same lines, one of them somewhere
  else); a move to the end; a line the document does not have writes nothing; a one-line document
  stays one line.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — the card says where its line is filed, the menu
  omits that section, choosing another moves the line in the file, and the card then says the new
  section; the usage line is only about the output now (one line per fact, three cards, one
  control each).
* Measured on the running application: the numbers in Consequences, with the board screenshotted
  before and after the move.
* `pnpm verify` — the whole gate.
