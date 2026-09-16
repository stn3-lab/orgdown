# ADR-0111: A Block Can Be Carried to Another Note by Hand

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/org-editor/model/block-drag.ts`,
  `features/org-editor/model/editor-extensions.ts`, `features/org-editor/ui/OrgEditor.tsx`,
  `features/open-documents/components/DocumentTabs.tsx`, `shared/lib/drag/note-drop-target.ts`,
  `pages/NotePage`); `F-CI-003` (US-CI-003.4); `ADR-0094` (the handle), `ADR-0099` (the cross-note
  move), `ADR-0109`/`ADR-0110` (the strip); `docs/design-system.md` §7

## Context

`US-CI-003.4` asks for a content block to be draggable **from one note to another**. Half of it
exists: `ADR-0099` gave the palette a command — 「把这一段移到别的笔记…」 — that takes the block the
caret is in, asks which note with the note picker, and writes two files as one undo step. What is
missing is the half the acceptance criterion actually names: **the hand**.

The obstacle is that `ADR-0094`'s block drag is a *pointer* gesture rather than a browser drag. The
handle captures the pointer (`setPointerCapture`), which is what keeps the moves coming while the
pointer crosses the text it is dragging through — and is also why the tab strip can never be a drop
target: not one pointer event reaches it. Meanwhile the strip is the only list of other notes on
screen while somebody is writing; the notes list is a different page.

## Decision

### 1. One attribute and one hit test are the whole contract

An element that stands for a note carries `data-org-note-drop="<slug>"`
(`shared/lib/drag/note-drop-target.ts`). The gesture asks `document.elementFromPoint(x, y)` what is
under the pointer and climbs to the nearest such element; while one is under it, it carries
`data-org-note-drop-over` so the element can draw its own highlight. Neither feature learns the
other's shape: the editor knows nothing about tabs, and the strip knows nothing about blocks.

### 2. The drop hands over the range the hand lifted

The page's handler takes `(note, range)`. A drag passes the exact lines it picked up; the palette
passes `null` and the existing "the block the caret is in" logic runs. Both end in
`noteRepository.moveBlock`, so both are the same edit — two files, one undo step, one notice.

This is deliberately **not** the caret's block: `ADR-0099` shipped a bug where the palette read the
page's last reported caret and moved the wrong paragraph, so the drag passes what it knows rather
than what the page last heard.

### 3. A drop on the note being written is not a move

The hit test skips the note the drag started in, so releasing over your own tab does nothing — the
same answer the note picker gives by offering every note but this one. Moving a block to the end of
the note it is already in is a thing a reader might want, and it is a different gesture (and, so far,
not one anybody has asked for).

### 4. There is one drop target at a time

While a note is under the pointer, the in-editor drop line is cleared: the pointer's answer is *that
note*, not a gap in this document. Two answers at once — a line saying "here" and a tab saying
"there" — is a gesture that has stopped saying anything.

### 5. The strip draws the highlight; the attribute decides

The tab under a drag is filled with the group's own material (`bg-brand-primary/15`) and the pointer
turns into a copy cursor. The style sits with the surface that owns it, driven by the attribute, so
the editor does not carry a single class name of the strip's.

The **placement** is unchanged: the block lands at the foot of the target note, one blank line away,
which is what `ADR-0099` decided for the command and what the same act should mean when it is
performed with the hand.

## Consequences

* `US-CI-003.4` now has both of its forms, and `F-CI-003`'s "not done" list loses the drag.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): with
  开始之前 and 间隔重复 open, dragging a block's handle from the second note onto the first note's tab
  fills that tab (`background-color` `oklab(… / 0.15)`, `data-org-note-drop-over` set) while the
  pointer is over it; releasing there moves the block — the source note went 42 lines to 39, the
  target 13 to 16, the block landed at the foot of the target — and the window stays on the note the
  writer was in.
* A drag that ends anywhere else is unchanged: the same in-editor move, or no move at all.
* **Still open, and named**: Option-drag to **copy** instead of move (the platform habit), edge
  auto-scroll for long notes (a long move is still two gestures), changing a heading's level by
  dropping it inside another section, dropping onto the side pane's note picker, dragging *from*
  another application onto a tab, and `US-CI-003.5` (reorganising notes in a structure view).

## Alternatives considered

* **Rewrite the block drag as an HTML5 drag** so the strip can be a native drop target. It would
  replace a working, precise gesture with one that competes with the browser's own text-selection
  drag inside the editor, to save one attribute and one hit test.
* **Let the strip own the whole gesture** (listen for drag events on itself). The events do not
  arrive: the pointer belongs to the handle for the duration.
* **Keep the caret's block as the payload.** The palette has to work that way — it has no pointer —
  but a drag knows exactly which lines it lifted, and the caret may have moved since.
* **Move the block when a tab is merely hovered** ("spring-loaded" folders). A hover that writes two
  files would make passing over a tab destructive; the drop is the commitment.
* **Only allow drops onto pinned tabs, or onto the side pane.** The strip is what is on screen while
  writing, and a note that cannot receive a block because it is not a favourite would be a rule
  nobody could guess.

## Compliance

* `apps/web/src/shared/lib/drag/note-drop-target.test.ts` — the hit test finds the note under the
  pointer and marks one at a time; the note being written is skipped; no hit test (jsdom) finds
  nothing; the mark is cleared on the way out.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — dragging a handle over an element that
  stands for another note marks it, draws **no** in-editor drop line, calls `onMoveBlockToNote` with
  the lifted range on release, leaves the document text untouched, and clears the mark.
* `apps/web/src/pages/NotePage.test.tsx` — the hand's drop moves the block between two real notes
  (both files change), leaves the writer on the note they were in, and says 「已移到《…》」.
* `apps/web/src/features/open-documents/components/DocumentTabs.test.tsx` — a tab carries the
  attribute for its own slug.
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers in Consequences,
  and the highlighted tab screenshotted mid-drag.
* `pnpm verify` — the whole gate.
