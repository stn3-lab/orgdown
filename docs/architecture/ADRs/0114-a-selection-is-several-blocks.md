# ADR-0114: A Selection Is Several Blocks

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/block-range.ts` `blockRangeAround`, `org/edit.ts`
  `moveRange`); `apps/web` (`features/org-editor/model/block-drag.ts`, `pages/NotePage`);
  `F-OE-001` (US-OE-001.5), `F-CI-003` (US-CI-003.3); `ADR-0094` (the handle), `ADR-0099`/`ADR-0111`
  (carrying a block to another note), `ADR-0112` (Option copies); `docs/design-system.md` §7;
  `docs/research/references.md` R71

## Context

`US-OE-001.5` asks for blocks to be picked up "like Lego bricks" — selected, moved, copied, deleted
— and `F-OE-001` has listed **block multi-select** as missing since the handle was built. Apple's
guidance is on the same page as the rest of the drag rules: "**Support multi-item drag and drop when
it makes sense.** People appreciate the convenience of dragging a group of items to a destination,
instead of dragging each item separately" (R71).

The obvious design — a separate "pick" state with Cmd-click and its own highlights, the way a list of
files works — has one problem here: this is a **text editor**. CodeMirror already has a selection,
already draws it, already lets a hand make one, and already lets a keyboard extend one. A second way
of picking would be a second thing to learn, a second picture of "what is chosen", and a second set of
rules about what a drag does with it.

## Decision

### 1. The handle carries the blocks the selection touches

A drag picks up **the blocks the selection begins and ends in**, snapped outward to block
boundaries: from the start of the block containing `selection.from` to the end of the block
containing `selection.to` (`blockRangeAround`). Everything between the ends travels — the carry is one
contiguous run of lines, so the blank lines inside it come along, which is what makes the result read
as one move rather than as a reshuffle.

Three consequences, all deliberate:

* a selection *inside* one block is that block, so a bare caret and a selected word behave exactly as
  they did before;
* an end that lands on a blank line **settles inward** — the nearest written line towards the other
  end — because nobody selects a gap in order to carry it, and the gap stays where it is;
* the pressed handle has to be part of the selection. A selection somewhere else on the page is not
  what the hand just grabbed, so that drag moves the pressed block alone.

### 2. Shift-clicking a handle extends the pick

Shift on a handle sets the selection from the caret's own anchor to that block, the same anchor a
shift-click in the text uses — so several blocks can be picked from the margin alone, without
dragging across the words in between. A plain click is unchanged: it drags the one block.

The text selection is not cleared or replaced by anything else, so the same pick can be used with the
keyboard: select three paragraphs, run 「把这一段移到别的笔记…」, and the command moves three.

### 3. One rule, two doors

The palette command and the handle ask the same question of the same function
(`blockRangeAround`). `ADR-0099` shipped a bug where the command read the page's last reported caret
and moved the wrong paragraph; the fix then was to read the live editor, and the fix now is that the
two forms cannot disagree about what "this selection" means at all.

### 4. A move tidies the seam it leaves, and does not let prose swallow prose

Carrying several blocks at once made two older faults visible, both in `moveRange`:

* **the seam.** A run taken out of a document with blank lines around it left a gap nobody asked for:
  moving the first paragraph to the foot left the file *starting* with a blank line, and a run between
  two blanks left two of them. The rule is now the one `cutRange` already applies line by line — two
  blank neighbours collapse to one, and a run taken from the top or the foot of the document leaves no
  blank at that edge, because the final newline is the file's shape and not a blank line between
  blocks;
* **the landing.** A paragraph written straight under another paragraph *is* that paragraph's next
  line — the exact failure `appendBlock` names for the cross-note case. So a moved run gets **one blank
  line where prose meets prose**, and none where it does not: two list items stay in one list, a
  headline needs nothing before its first line, a keyword and a table row keep themselves apart.

## Consequences

* `US-OE-001.5`'s multi-select is done for the acts that already existed — moving, copying (Option,
  `ADR-0112`) and carrying to another note (`ADR-0111`) all work on a picked run, unchanged, because
  they were always range-based.
* A drag that used to move one paragraph now moves a picked span when there is one, so the same
  gesture gets *more* done with no new mode to be in: the selection is the mode, and it is always
  visible.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): selecting
  from a note's first heading into its third block and dragging the first handle holds **five** lines
  back (the whole touched run, blank lines included), draws the drop line where the pointer is, and
  moves all of it in one edit.
* **Still open, and named**: **non-contiguous** picks (Cmd-clicking several handles) — CodeMirror can
  hold several ranges, but a move of disjoint runs is a different edit from a move of one, and the
  blank-line rules above would have to be answered per run; deleting a picked run as *blocks* (the
  Delete key already removes exactly what is selected, which is what every editor does); and the
  same pick carried into the *side pane* rather than a tab.

## Alternatives considered

* **A pick state of its own** (Cmd-click a handle, chips, its own highlights). A second picture of
  what is chosen in a surface that already draws one, and a second set of rules about what a drag does
  with it — for a text editor, the selection *is* the multi-select.
* **Non-contiguous picks now.** They need `moveRanges`/`copyRanges` over disjoint runs, with the seam
  and landing rules applied per run, and a decision about what a drop between them means. Worth doing;
  not worth guessing at the same time as the contiguous case.
* **Snapping ends to whole blocks by *trimming* rather than outward.** "Select half a paragraph, carry
  half a paragraph" would surprise anybody who selected three paragraphs and got two and a half.
* **Refusing a selection that starts or ends on a blank line.** The gap is between two blocks; the
  hand selected across it, and settling inward is what they meant.
* **Inserting a blank line after every moved run.** Two list items separated by a blank line are two
  lists, and the existing drag tests say an item landed under its sibling stays in the list.

## Compliance

* `packages/orgdown-core/src/org/block-range.test.ts` — a selection inside one block is that block; a
  selection across blocks covers them and everything between; a heading start carries the whole
  section; an end on a gap settles inward; the ends may be given in either order; a line that does not
  exist answers nothing.
* `packages/orgdown-core/src/org/edit.test.ts` — a multi-line run moves down in one edit and reports
  where it landed; a paragraph moved to the foot does not merge with its new neighbour; two list items
  stay adjacent; no leading blank is left when the run came from the top, none trailing when it came
  from the foot, and two blank neighbours collapse to one; the file keeps the ending its final newline
  casts.
* `apps/web/src/features/org-editor/ui/OrgEditor.test.tsx` — a selection from the first paragraph into
  the third holds five lines back and moves all of them in one edit; a shift-click on a handle
  extends the selection from the caret to that block and lifts the same run.
* `apps/web/src/pages/NotePage.test.tsx` — with three paragraphs selected, 「把这一段移到别的笔记…」
  takes all three to the target and leaves only the fourth behind.
* Measured on the running application (`docs/guides/ui-probes.md`): the numbers in Consequences, and
  the picked run screenshotted mid-drag.
* `pnpm verify` — the whole gate.
