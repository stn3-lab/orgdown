# ADR-0094: A Block Is Moved by Its Handle

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`src/org/block-range.ts`, `src/org/edit.ts`'s
  `moveRange`); `apps/web` (`features/org-editor/model/block-drag.ts`,
  `features/org-editor/ui/block-grip.ts`, `model/editor-extensions.ts`); `F-CI-003` US3
  AC1–AC6, `F-OE-001`; `ADR-0054` (the margin is where the editor's glyphs live), `ADR-0080`
  (a recording is stored before it is linked), `ADR-0002` (the file is the user's bytes)

## Context

`F-CI-003` US3 asks for the mouse: *"在笔记编辑器中，通过拖放操作来重新排列文本段落、列表项、
图片、标题等内容块"*, with a handle to start from, an indicator where it would land, one undo
step, and no stall on a long note. The editor could already move a block — `Mod-Shift-ArrowUp`
and `ArrowDown` move a selection a line at a time over `moveLines` — and `F-OE-001` named the
missing half: *"块的拖拽与…"*.

Two questions had to be answered before any code, and neither of them is about the mouse:

**What is a block?** The document already answers this three times over — `documentBlocks` for
tables and `#+BEGIN_…` blocks, `parseOrgDocument` for a heading's subtree, `listItemOf` for an
item — and a fourth answer would be a fourth thing that can disagree. What a *move* needs on top
of them is one rule that none of the three states: **the innermost thing containing the line
wins**, with the headline's own line being the headline's block rather than the paragraph under
it.

**What is a move?** A drag is not an edit that happens to be made with a mouse: it is a range of
lines lifted out and put down somewhere else, in one transaction, so one `Cmd+Z` takes it back.

## Decision

### 1. `blockRangeAt` — the innermost block, from the parsers that exist

`packages/orgdown-core/src/org/block-range.ts` answers, for a line: a delimited block, a table or a
drawer **first** (its lines are only that thing together); then a **headline** with everything
under it down to the next heading of any depth; then a **list item** with the lines indented under
it; then the **paragraph** the line is written in, bounded by the structure around it — because
the reader's own grouping puts a heading and the paragraph beneath it in the same run, and a
handle on a sentence must not move the chapter it sits in.

A second walk, `blockStartLines`, names where a handle belongs (the start of each block). It is one
pass over the document, cached in the editor against `state.doc` — a `Text`, immutable and stable
until the text changes — because the gutter asks on every scroll and a long note cannot afford a
parse per line.

### 2. `moveRange` — one edit, wherever it was dropped

`moveRange(content, range, target)` lifts the range out and puts it down before the line it was
dropped on, returning the new text and **where the range now starts and ends**. It is a sibling of
`moveLines` (the key's version, one position at a time) and it shares that function's discipline:
an invalid range, or a target inside the range or in one of the two gaps it already touches, is
not a move, and the answer is the text unchanged.

Two details are the whole reason it lives in the package rather than in the editor:

* **the gap the block is already in is not a place** — dropping a block where it came from does
  nothing, because a hand that changes its mind should not leave an edit behind;
* **a file that ends with a newline ends with an empty last line, and that line is not a place**
  either: `"a\nb\nc\n"` moved to the end is `"b\nc\na\n"`, not `"b\nc\n\na"`.

### 3. The gesture is the gutter's

The handle is drawn in a **second gutter** beside the fold chevrons — same 0.9rem column, same
transparent background, same reveal-while-the-pointer-is-in-it rule (`ADR-0054`) — because the
margin is already the place this editor puts its glyphs, and a handle that appeared over the text
would sit on the writing. Nothing is drawn on a **blank** line: dropping *beside* one is how a
paragraph gets air around it, but there is nothing there to pick up.

The pointer handlers live on the gutter, not on the editor's content: CodeMirror delivers a
plugin's own `eventHandlers` to the content DOM, and a handle is outside it, so a `pointerdown` on
a handle would never arrive. The gesture then captures the pointer, which is what keeps the moves
coming while the pointer is over the text it is dragging through.

### 4. What it looks like on the way

The dragged lines are held back (`.cm-org-drag-source`, 40% opacity) and the gap is drawn as a 2px
brand line at the **top** or the **foot** of the block under the pointer
(`.cm-org-drop-above` / `.cm-org-drop-below`) — so "above this" and "below this" cannot be
confused, and both are inside the editor's own theme rather than a floating overlay
(`F-CI-003` US3 AC2/AC3).

Where it lands is decided by `dropIndex`: the pointer is in one half of the anchor block or the
other, measured against the line's own box, and a drop that names one of the two gaps the block
already sits in is no drop at all.

### 5. One transaction, and the narrowest one

The release dispatches a single change — the smallest span that turns the old text into the new
one, found by keeping the common head and the common tail (`narrowestChange`) — plus a selection
at the block's new first line, so the caret follows what the hand did. One edit means one undo
step (`AC5`), and the unchanged text keeps its identity, which matters here more than elsewhere:
the note is the user's file (`ADR-0002`), and folding, decorations and the caret all have to live
through the move.

## Consequences

* A paragraph, an item (with its children), a whole table, a code block or a section can be
  rearranged with the mouse; the same ranges are what the keyboard moves one line at a time, and
  what a future "move to another note" would carry.
* **No re-levelling.** A block lands exactly as written: dragging a `**` heading above a `*`
  heading does not turn it into a subheading, and dragging an indented item out of a list keeps
  its indentation. Re-levelling on drop is a *different* edit with a different rule (it changes
  what the text means), and it is named as the next step rather than smuggled in here.
* Dragging between two notes (`US-CI-003.4`) is still open: it needs a cross-document gesture and
  a decision about move-versus-copy, and this ADR deliberately does not pretend to have one.
* The editor does not auto-scroll while a block is dragged to the edge of the viewport. Named, not
  hidden: a long note is dragged in two moves today.
* `pnpm verify` is the gate, as always.

## Alternatives considered

* **HTML5 drag and drop** (`draggable`, `dragstart`/`dragover`). The platform's own drag image, and
  no control over the drop line; it also fights the editor's selection handling and reports coarse
  positions on some platforms. Pointer events with capture are what a text editor needs here.
* **The fold gutter, one glyph.** Two actions in one 14px column: a heading would show a chevron
  *or* a handle, and whichever lost would become unreachable exactly where it is wanted. Two
  columns cost 10px of margin and keep both offers (the reference puts them side by side for the
  same reason).
* **Reading the whole document into `moveLines` repeatedly.** One move per position, one undo step
  per position: a drag would be a ten-step edit.
* **Replacing the whole document with the new text.** Correct, and one undo step — but it throws
  away every mapping the editor holds (folding, decorations, the caret) for text the user never
  touched. `narrowestChange` keeps the edit to the span that actually differs.
* **Moving the *nearest* block instead of the innermost one.** A handle on a paragraph inside a
  chapter would move the chapter; a handle on a table row would move the table by accident and the
  row by intent, depending on which parser answered first.
* **Re-levelling on drop** (what an outliner does when you drop a heading inside another). It is
  the same gesture and a different edit, and doing both in one release means one of them has no
  way to be undone on its own.

## Compliance

* `packages/orgdown-core/src/org/block-range.test.ts` — a heading takes its section (nested or
  not), prose takes its paragraph and not the section above it, an item takes its children and not
  its siblings, a continuation line belongs to the item it is written under, a table and a
  `#+BEGIN_SRC` block travel whole from any line inside them, a blank line is its own block, and a
  line that does not exist has no block; `blockStartLines` is ordered, has no repeats, and puts
  every handle at the start of the range it moves; `dropIndex` names the gap above or below an
  anchor and refuses the two gaps the dragged block already touches.
* `packages/orgdown-core/src/org/edit.test.ts` — `moveRange` puts a range where it was dropped, in
  one edit; reports where it landed; appends rather than overflowing; is a no-op for the gaps it
  came from, for an impossible range and for a target that is not a line; and does not treat the
  empty line a final newline casts as a place.
* `apps/web/src/features/org-editor/model/block-drag.test.ts` — the narrowest change rewrites only
  the span that differs, is empty when nothing changed, reduces to an insertion or a deletion, and
  rebuilds any pair of texts (including `"aa"` → `"a"`, where the head and the tail are the same
  character).
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — a handle is offered on every block and
  none on a blank line; and a gesture (driven with the two measurements jsdom cannot provide,
  stubbed) lifts a block, draws the gap, and writes `第一段\n\n- 乙\n- 甲\n`.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset, a real
  pointer through Chromium): dragging the second list item above the first showed **1 held-back
  line and 1 drop line** while the pointer was down, put the item first, and `Cmd+Z` restored the
  original order; dragging the section 「为什么有效」 below the task block lifted its **3 lines**
  (heading, body, blank), and the section's own body travelled with it — it ended after the
  section that used to follow it and before the one that was already below — with `Cmd+Z`
  restoring the order. Screenshots in both states.
* `pnpm verify` — the whole gate.
