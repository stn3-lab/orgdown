# ADR-0113: A Drag Scrolls the Box It Is Over

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`shared/lib/drag/auto-scroll.ts`,
  `features/org-editor/model/block-drag.ts`); `F-CI-003` (US-CI-003.3); `ADR-0094` (the handle),
  `ADR-0112` (Option copies); `docs/design-system.md` §7; `docs/research/references.md` R71

## Context

Apple's guidance asks for the last piece of a drag we had not built: "**Scroll the contents of a
destination when necessary.** When people drag an item within a scrolling container that has a lot
of content, the content can **automatically scroll** as people move the item over it … but if they
continue the drag operation outside of the container, automatic scrolling is no longer necessary"
(R71).

Read on the running application, the gap was plain: the demo note is 1742px taller than the window,
and carrying its first block to the foot meant dropping it partway, scrolling, and picking it up
again — two gestures and a scroll wheel for one thought.

One measurement decided the shape of the fix. **The editor is not the scroller.** A note's editor has
no height of its own; the column the page lives in scrolls, and CodeMirror's own scroller never does.
So the answer cannot be "scroll the editor": it has to be "scroll the box the pointer is inside",
which is true of the note page, of a future split pane, and of a note read inside any other
container.

## Decision

### 1. The scroller is found, not chosen

`scrollerUnder(x, y)` asks the document what is under the pointer and walks up to the first ancestor
that **can** scroll: content taller than its box *and* an `overflow-y` that says scrolling is allowed.
"Measured rather than assumed", because `overflow: hidden` also holds content taller than its box and
scrolling that by hand is not a drag's business. A pointer that has left the container — over the tab
strip, over the rail — finds no scroller and the scrolling stops by itself, which is the second half
of the guideline sentence.

The walk also skips boxes that cannot scroll, which is what makes the search honest: the paragraph
under the pointer is not a scrollport, the editor's content is not one, and the column is.

### 2. The speed is linear in how deep into the margin the pointer is

`scrollStep(y, top, bottom)` returns nothing in the middle, ramps up over the last
`AUTO_SCROLL_MARGIN` (48px) at each edge, and stops at `AUTO_SCROLL_MAX_STEP` (14px a frame). Linear
rather than a constant because the reader can then feel the difference between "nearly there" and "at
the very edge", and capped because a pointer dragged clean out of the window should not fling the
document to its end.

A box with no room to spare — `bottom - top <= margin * 2` — never scrolls, or every position inside
a short pane would be "near an edge" and the content would creep under a pointer that is doing
nothing.

### 3. The gap is asked again every frame

The loop is `requestAnimationFrame`, and each frame re-asks three things rather than remembering
them: which box is under the pointer, how fast it should scroll, and **where the block would land**.

That last one is the reason this cannot be a decoration-only feature: the content moves under a
pointer that does not, so the line the reader is aiming with has to be recomputed or the block lands
somewhere they never pointed at. It is the same `updateDrag` the pointer's own moves use — the
gesture's answer to "where is the pointer" was factored out of its event handler for exactly this.

### 4. One frame in flight, and nothing outlives the drop

The loop is a single scheduled frame per editor, started when a move arrives near an edge and never
stacked. It stops in the two ways that matter: the pointer leaves the margin or the container (the
frame asks, finds `0` or `null`, and does not reschedule), or the gesture ends — `pointerup` and
`pointercancel` cancel the pending frame before they write anything.

## Consequences

* One gesture now carries a block the length of a note: measured on the running application
  (`docs/guides/ui-probes.md`, the `demo` dataset), with the pointer held 20px above the foot of the
  window the column scrolled from 0 to 90 and then to **576** over the next 900ms while the pointer
  did not move, the drop line stayed at the pointer, and the release cleared the drag and followed
  the block (the page settled at 379 as the caret went to where the block landed).
* The rule is not about the editor: any draggable surface that uses these two helpers scrolls
  whatever box it is over, which is why they live in `shared/lib/drag/` beside the note drop target
  rather than in `org-editor`.
* `F-CI-003`'s open list loses its last drag *mechanism* item; what remains there is about other
  gestures and other surfaces (a heading's level from where it is dropped, dragging from another
  application, a structure view, block multi-select).
* **Still open, and named**: a note dropped *inside* a collapsed section does not scroll it open, and
  the rail does not autoscroll the note list — neither has a scrollport a block can be dragged over
  today.

## Alternatives considered

* **Scroll the editor's own scroller** (`view.scrollDOM`). Measured: it does not scroll — the note
  page's column does — so the feature would have looked implemented and done nothing, which is the
  worst of both.
* **Scroll the window** (`window.scrollBy`). The window does not scroll either: one column owns the
  scrollbar (`ADR-0059`'s layout rule), and a drag has to scroll *that* column.
* **A constant speed near the edge.** Simpler, and it makes the near-edge region a binary thing: the
  reader cannot slow it down to aim.
* **Use `scrollIntoView` or smooth scrolling.** Motion the user did not ask for, and this design
  system allows animation only under 300ms and only for what the user did (`ADR-0054`'s sibling
  rule); a frame-by-frame nudge against a held pointer is feedback, not animation.
* **Compute the drop target from the scroll position instead of the pointer.** One source of truth,
  but the wrong one: the pointer is what the reader is aiming with, and the scroll is what the
  document is doing about it.

## Compliance

* `apps/web/src/shared/lib/drag/auto-scroll.test.ts` — nothing in the middle of a box, up near the
  top, down near the foot, linear in the depth and capped, and nothing at all for a box with no room
  to spare; the scroller search finds the scrollable ancestor, walks past a box that cannot scroll,
  finds nothing over a plain paragraph, and finds nothing where the environment has no hit test.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — a block held 6px from the foot of a
  200px pane scrolls it, the drag is still in the air while it does, and letting go stops it.
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers in Consequences, and
  the drag screenshotted mid-scroll with the drop line at the pointer.
* `pnpm verify` — the whole gate.
