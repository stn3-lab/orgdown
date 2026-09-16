# ADR-0112: A Held Option Makes the Drop a Copy

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/edit.ts` `copyRange`, `org/block-range.ts` `dropSlot`);
  `apps/web` (`features/org-editor/model/block-drag.ts`, `model/editor-extensions.ts`,
  `shared/lib/drag/note-drop-target.ts`, `features/open-documents/components/DocumentTabs.tsx`,
  `pages/NotePage`); `F-CI-003` (US-CI-003.3, US-CI-003.4); `ADR-0094` (the handle), `ADR-0099`
  (the cross-note move), `ADR-0111` (the tab as a destination); `docs/design-system.md` §7;
  `docs/research/references.md` R71

## Context

A drag has two outcomes, and until now ours had one: `ADR-0094`'s handle moves a block, and
`ADR-0111` carries it to another note — also a move. `F-CI-003` has listed the missing half since the
first version of the gesture: "**复制**而不是移动（Option 拖拽的习惯）".

Apple's HIG page on drag and drop answers the whole question, and it is quoted here because every
clause of this ADR is one of its sentences (R71):

* "Depending on various factors, the drag and drop action might **move** the selected content to the
  destination or **copy** it. After a successful drop, moved content exists only in the destination;
  copied content exists in both locations. As a general rule, dropping selected content **within the
  same container moves it**, whereas dropping content in a **different container copies it**."
* "**Determine when dragging and dropping content within your app results in a move or a copy.** …
  Before you change these defaults, consider the behavior that most people expect and prefer the one
  that is least likely to result in frustration or data loss."
* "When a physical keyboard is attached, **check for the Option key at drop time**. When people hold
  the Option key while dragging, they can force a drag-and-drop operation **within the same
  container** to behave like a copy. If people stop holding Option before dropping content in the
  same container, the drag operation results in a move."
* "After a drop, **maintain the content's selection state in the destination** … People expect the
  content they drop to remain selected so they can immediately act on it."

One of those sentences pushes against what we already shipped, and the tension is worth stating
rather than hiding: by that rule a block dropped on **another note** — a different container —
should copy by default, while ours moves (the command did first, `ADR-0099`, and the drag follows
it). We are keeping the move, for the reason the same page gives: "prefer the one that is least
likely to result in frustration or data loss" is a judgement about *our* users, and a note is not a
separate container in the sense the guideline means — both notes are one workspace whose whole point
is that moving a thought between documents is an edit, undone in one step, with a snapshot of both
files taken first (`ADR-0022`). What the guideline changes, then, is the **modifier**: Option is now
the way to ask for a copy, and the drag says which one it is about to do.

## Decision

### 1. Option decides, and it is read at drop time

Holding Option while dragging makes the drop a **copy**, in both places a block can land: the gap
inside the document it came from, and another note's tab. Letting go of Option before the drop goes
back to a move, which is why the state is read on every pointer move *and* on the drop rather than
being latched when the handle was pressed.

The keyboard's equivalent stays what it is: `Mod+Shift+ArrowUp/ArrowDown` moves a line, and a copy
within a document has no key of its own because nothing in the editor does — the palette's
「把这一段移到别的笔记…」 and the drag are the two forms of the cross-note act (`ADR-0111`), and
Option is the third.

### 2. A copy is the same block, written twice; the caret follows the copy

`copyRange` is `moveRange` without the cut: the lifted lines are written into the gap the pointer
named and the original is left byte for byte. The returned range names the **copy**, so the caret
lands there — which is the HIG's "people expect the content they drop to remain selected" applied to
the doc that has a caret, while the source keeps its text and loses nothing.

### 3. The gaps a move refuses are exactly the ones a copy wants

`dropIndex` returns `null` when a drop lands in one of the two gaps the dragged block already
touches: "asking for it is how a hand says never mind" (`ADR-0094`). A copy dropped there is not a
never-mind, it is **how a paragraph is duplicated**, so the slot is computed separately
(`dropSlot`) and only a *move* applies the veto.

### 4. Across notes a copy writes one file, not two

The move writes both notes and records them as one undo step (`ADR-0099`). A copy writes **only the
target** — `noteRepository.append`, the same path a note's own 「加进这篇」 uses — so the source file
is not touched, the history has one write to undo, and the copy lands at the foot of the target in
its own paragraph, exactly where a moved block lands.

The notice says which happened: 「已移到《…》。想收回就从命令面板里撤销。」 or 「已复制到《…》，原来
那段也还在。」 A reader who cannot tell those apart will undo the wrong thing.

### 5. The feedback says which, and it cannot be the pointer

While the pointer is over a gap in the document, a **copy** draws the same drop line **dashed**
instead of solid; while it is over another note's tab, the tab keeps the group's fill and gains a
dashed ring. The vocabulary is one word long: **dashed means the original stays**.

The pointer itself cannot carry that answer, which is worth recording because it is the obvious
first idea: `ADR-0094`'s handle holds the **pointer capture** for the whole gesture, so the cursor
during a drag is the captured element's and not the style of whatever the pointer is over. The
`cursor: copy` a browser would draw for a native drag is therefore not available to us, and the two
surfaces draw the difference instead.

## Consequences

* `F-CI-003`'s "复制而不是移动" is done for both forms of the gesture, and the item leaves that
  document's open list.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): with two
  notes open and Option held mid-drag, the target tab reads `data-org-note-drop-over="copy"` and is
  drawn with a dashed ring; on release the source note is **byte-identical** (42 lines before and
  after) and the target grows by the block (13 lines to 16), with the copied block at its foot.
* Undo has one step in either case: a move undoes both files together, a copy undoes one.
* **Still open, and named**: Option-drag **from another application** onto a tab (that needs the
  browser's own drag, which is a different gesture — `ADR-0111`'s constraint), auto-scrolling the
  destination while a block is dragged near its edge (R71 asks for it: "the content can automatically
  scroll as people move the item over it"), changing a heading's level by where it is dropped, and
  block multi-select (`US-OE-001.5`).

## Alternatives considered

* **Follow the guideline to the letter and make a cross-note drop copy by default** (a different
  container copies). It would make the drag and the command mean two different edits, would leave a
  block behind every time somebody tidied a note into another one, and the "least frustration"
  sentence points the other way when the whole workspace is one document set and every write is
  snapshotted and one-undo.
* **Latched Option** (decide when the handle is pressed). The guideline is explicit that releasing
  Option before the drop means a move, and a latched decision would ignore a reader who changed
  their mind while the block was in the air.
* **A copy modifier that is not Option** (`Mod`-drag, a modifier on the *grip*). Option-drag is the
  habit on every platform we ship, and a second invented chord is a second thing to learn.
* **Draw the copy line in a second colour instead of dashed.** A colour in this rail already means
  something (brand is "current"); dashes carry no other meaning, and they read in both appearances.
* **Say it in words** (a chip near the pointer reading 「复制」). It is a label chasing a pointer,
  and the shape of the line already says it.
* **Block the cross-note copy for now** and ship only the in-document one. Half of the feature is
  not a feature: the reason to hold Option is most often "keep it where it was too", and the tab is
  one of the two places a block can go.

## Compliance

* `packages/orgdown-core/src/org/edit.test.ts` — a copy is written where it was dropped with the
  original untouched; a paragraph duplicates right where it already is; a multi-line copy stays in
  order and reports where the copy landed; the empty line a final newline casts is not a place; an
  impossible range or target changes nothing.
* `packages/orgdown-core/src/org/block-range.test.ts` — `dropSlot` names the gap without the veto,
  and `dropIndex` still refuses the gaps that mean "never mind".
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — Option held, the gap is drawn as a copy
  (`.cm-org-drop-copy`), and the release leaves the paragraph in **both** places with the copy where
  the hand put it; without Option the same gesture still moves; a block dropped on a tab reports
  `copy` and leaves the document untouched.
* `apps/web/src/shared/lib/drag/note-drop-target.test.ts` — the mark carries `move` or `copy`, and
  it changes when the key does.
* `apps/web/src/pages/NotePage.test.tsx` — with Option held, the hand's drop writes **only** the
  target note, the source is untouched, and the page says 「已复制到《…》」.
* `apps/web/src/features/open-documents/components/DocumentTabs.test.tsx` — a tab draws itself
  differently for the two modes, and the copy mode is the dashed one.
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers in Consequences, the
  dashed ring screenshotted mid-drag with Option held.
* `pnpm verify` — the whole gate.
