# ADR-0131: A Material Is Used Where the Sentence Is

* **Status**: Accepted — the rule stands; which document is asked changed with
  [ADR-0132](0132-the-workbench-holds-the-references.md) (the **output's** section when it cites
  the material, the **board's** when only the board holds it)
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/clusters/model/cluster-sections.ts` (new),
  `features/clusters/model/cluster-gather.ts`, `features/clusters/model/cluster-layout.ts`,
  `features/clusters/components/ClusterCanvas.tsx`, `pages/ClusterBoardPage.tsx`);
  `packages/orgdown-core/src/org/edit.ts` (`insertBlockAt`, moved out of the journal writer);
  `F-OE-013` (the workbench), `F-OE-009` (references and section anchors);
  `ADR-0127` (materials are the deliverable's citations), `ADR-0129` (gathering writes the
  reference), `ADR-0130` (composition), `ADR-0061` (the line a backlink is on),
  `ADR-0015` (anchors), `ADR-0002`

## Context

The canvas could say **what** a material is (its name, its opening) and **which other materials
it talks to** (`ADR-0128`). The question it could not answer is the one the product's own
description of a cluster is about: 很多资料被我们吸收的观点的集合被**合理地编排**起来形成文章. A workbench
holding ten sources and no plan is ten cards.

Two facts were already in the workspace, unused:

* **the deliverable's own outline.** An article uses a source *in a section* — 结论, 相关工作,
  下一步 — and the deliverable's headings already have anchors, because they are what links and
  `?section=…` addresses use (`F-OE-009`, `ADR-0015`). Nothing has to be invented to name a
  section;
* **the line a citation is written on.** `referencesFrom` reports it, for the reason `ADR-0061`
  gives: "this document points at you" is worth less than "this document points at you *here*".

This is also the moment `ADR-0129` was waiting for. Its rejected alternative was "writing the
reference at the caret (so the user controls the section)", refused *for now* in as many words:
*"The alternative becomes right when the canvas can show where in the document a material is
used."* `ADR-0130` listed the same gap under "Named, not hidden" — composition writes prose with
citations and *"does not attach a material to a specific section"*. The canvas can now show
where a material is used, so it can also be told where to put one.

## Decision

### 1. A material's section is derived, not stored

`deliverableSections(body)` lists the deliverable's headings with their anchors — the same names
a link, a `?section=…` address and the outline use, taken from `headingAnchors` rather than
derived again — and, for each, the line a block added to it is inserted before.
`sectionAtLine(sections, line)` answers **the innermost heading at or above the line**.

Nothing about it is written down. There is no field on a card and no section list in
`.orgdown/clusters/<slug>.json`: `ADR-0002`'s test is that deleting a second store must not lose
anything the text says, and the outline is the text.

Two lines answer *nothing* rather than being guessed at: a line above the first heading (a note's
preamble is not a section) and a line the document no longer has, which the index can still
remember (`ADR-0061`). The card then says nothing, instead of pointing at the wrong paragraph.

### 2. A card says what the material is *for*, and goes there

The material card's footer is `用在「结论」` — a link to `/notes/<slug>?section=<anchor>`, which
is **the paragraph that uses it**, not the material's own first line. That is the difference
between "here is a source I collected" and "here is where I said something with it".

The header counts the sections in use (`3 件物料 · 用在 2 个小节`). Roughly: ten sources cited in
two sections is a draft with a plan, and ten sources in ten sections is ten stubs.

### 3. Gathering can be aimed at a section

The gathering row (`ADR-0129`) gains one control: a select of the deliverable's headings,
indented by depth, defaulting to 文末. Taking a candidate writes the reference into the chosen
section; everything else about the take is unchanged — one action, one line, the ordinary save,
one `Cmd+Z`.

A select rather than a row of chips, for the reason the settings dialog gives for its own
selects: **every section of the deliverable is a real answer**, and a control that offered the
first four would be the product deciding which parts of somebody's outline matter.

### 4. "Into a section" means the end of its subtree

`insertAt` is the heading's `subtreeEnd` — after everything the section says, including its
subsections. That is where Org's own capture puts a block aimed at a headline, and it is the one
answer that never lands *above* the subsection the material belongs with. Appending to the end of
the document stays available (文末), and a heading with no content of its own simply gets the
material as its first line.

### 5. The insertion rule is one rule, and it lives in the core

`insertBlockAt` moves out of `packages/orgdown-core/src/journal/file.ts`, where it was the private
rule for "a new entry goes between two entries", into `packages/orgdown-core/src/org/edit.ts`.
Both writers now use it: exactly one blank line above and below the inserted block, with blank
lines above the insertion point collapsed so writing twice into the same place does not
accumulate empty lines.

The gathered line is written at column zero, which is the shape `ADR-0129` already gave it (and
the shape the workspace's own notes use). Nothing is re-indented and nothing above is rewritten:
the deliverable stays the document the user wrote, with one more line in it.

### 6. The canvas finishes its own taps, because the card cancelled the pointer

A card cancels `pointerdown` — that is what keeps a drag from turning into the browser's own
link-drag (`ADR-0127`) — and *a cancelled `pointerdown` is a browser that never fires the `click`
a link navigates on*. So **every link on a canvas card was dead to the pointer**: the output's
title, a material's title, and the new section footer. Only a programmatic `.click()`
navigated, which is exactly why no jsdom test had ever noticed.

The canvas therefore finishes the gesture itself: on `pointerup`, a pointer that travelled less
than four pixels is a **tap** — the link under it is opened through the router, or in a new tab
when ⌘/Ctrl/Shift is held — and anything further is the drag it always was. Keyboard activation
is untouched: `Enter` on a focused link is a `click` the browser does fire, and the router
handles it as it always did.

### 7. A press on the background pans, which it never did

The other half of the same handler was dead for the same kind of reason. `ADR-0127` §5 promised
two gestures — drag a card, drag the background — and the background half asked whether the
pointer's target *was* the surface or the `svg`. Neither is ever true: the `svg` is
`pointer-events-none`, and everything else sits inside the wrapper the cards live in, which
covers the surface. So **the canvas could not be panned at all**, and a layout wider than the
window (a phone, a workbench of thirty materials) hid every card outside the top-left corner
with no way to reach it.

The rule is now the one the structure already implies: a card stops the event and moves itself,
so **everything that reaches the surface is a pan**. (There is no third case to ask about — the
`svg` is decorative and takes no pointer, so nothing else can arrive.)

## Consequences

* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset) on the
  workbench of 周回顾: before gathering, the one material card reads `用在「线索」` and links to
  `/notes/周回顾?section=线索`; the header reads `1 件物料 · 用在 1 个小节`; the picker offers
  文末 plus the note's four headings. Gathering 开始之前 with 检查清单 chosen writes
  `- [[orgdown://note/开始之前][开始之前]]` **between the checklist and the next heading** — read
  back from the document, the reference is the line after 挑一件下周要试的事 and the line before
  * 线索 — and the new card says `用在「检查清单」`, so the canvas and the file agree because the
  canvas read the file.
* The workbench now answers the product's own sentence about itself: materials that were
  "absorbed" are shown against the part of the writing that absorbed them, and a material can be
  filed where it will be used while it is being collected.
* **A defect the probe found, and it would have shipped**: the section footer is a link, so the
  probe clicked it — and nothing happened. Neither did a plain click on a material's title, nor a
  hand-made pointer down/up on either, while `link.click()` from the console navigated fine. The
  cause is decision 6: a card cancels `pointerdown` so dragging works, and the browser then never
  fires `click`. After the fix, measured in the same browser: title → `/notes/间隔重复`,
  footer → `/notes/周回顾?section=线索` (the note opens in reading mode with 线索 highlighted, on a
  390px-wide window with no horizontal overflow), and a drag still lands the card where it always
  did — `572, 248`, the number `ADR-0127` recorded.
* **A second defect, one line below the first**: the same probe dragged the empty part of the
  canvas and the transform stayed `translate(0px, 0px)`. A press on the background lands on the
  wrapper the cards live in, which is neither of the two targets the old test allowed, so
  decision 7's handler never ran — `ADR-0127` §5's "drag the background" was false from the day
  it was written, and the card that the ADR-0127 probe dragged by hand was the only gesture this
  surface ever had. After the fix, the same gesture gives `translate(-200px, -160px)`, and the
  card drag still ends at `552, 228` for the same movement.
* **Composition moves sections, and that is honest** (`ADR-0130`): a pass that rewrites the body
  may rename, merge or reorder headings, and every card's section follows the text on the next
  read. Nothing has to be migrated, because nothing was stored.
* A card is taller by one line, so the section footer is never what gets clipped: the canvas'
  card size grew from 288×132 to 288×148 (`CLUSTER_CARD_SIZE`), which the automatic layout uses
  for every gap it leaves. Positions a user chose are unaffected — they are points, not sizes.
* **Named, not hidden**: a title with no headings has no picker and no card footers (the truth,
  not a rounding error); a material cited **above** the first heading is in no section and says
  so by saying nothing; dragging a candidate onto a section of the canvas — placing a card in the
  part of the work it belongs to — is not in this slice; and the composition pass still does not
  file materials into sections itself, because filing is the user's judgement and the control is
  one click away.
* **Named, not hidden (2)**: a card's opening is still the material's **first line, as written**,
  so a note that begins with a heading shows its marker (`* 什么时候再看一次`) — visible in the
  probe screenshot, between a clean footer and a raw one. The notes grid already reads a preview
  properly (`features/notes-grid/model/note-card.ts`: markup dropped, links shown by their
  label, code skipped), and giving the workbench that same preview is its own decision — the
  point of saying it here is that the workbench is not allowed to grow a second, quieter idea of
  what a preview is.

## Alternatives considered

* **Storing the section on the card, or in the layout file beside the positions.** Rejected on
  `ADR-0002`'s test: deleting `.orgdown/clusters/<slug>.json` would then lose which section a
  material is used in — a fact the document states, in the line the citation is on.
* **Inserting at the heading's own content end (`bodyEnd`) rather than its subtree end.**
  Rejected: a material gathered into 相关工作 would land *above* the 相关工作 › 既有方案 that it is
  about, and a heading with only subsections would get the material above all of them.
* **A row of section chips instead of a select.** Rejected for the reason the settings dialog
  gives: a note with twelve headings would need a control that either wraps into a paragraph of
  its own or silently offers the first few.
* **A `#+SECTION:` property, or a `:SECTION:` on the reference.** Rejected: it invents syntax for
  a fact the position of the line already carries, and it would be a second place to keep in step
  with the outline.
* **Filing a material into a section by asking the agent** (as part of composition, `ADR-0130`).
  Rejected for this slice: the review is for prose, and filing is a judgement the user makes in
  one click — while the agent rewriting the body already moves sections with it.
* **Dragging a candidate chip onto a section of the canvas.** Rejected for now: the canvas has no
  section-shaped drop target yet, and a drop that guessed the section from the nearest card was
  the alternative that could be wrong silently.
* **Making `?section=` the card's *only* link** (dropping the way to the material itself).
  Rejected: the card still has to open the thing it names. Two links on one card, one of them the
  way in to the deliverable's sentence, is what the two questions need.

## Compliance

* `packages/orgdown-core/src/org/edit.test.ts` — `insertBlockAt` in the middle of a document, at
  the end, in an empty document, and with an index outside the document (a section that moved
  between the read and the write must not lose what the user gathered).
* `apps/web/src/features/clusters/model/cluster-sections.test.ts` — sections are named the way a
  reference names them (a repeated title is numbered, a `CUSTOM_ID` wins), a block added to a
  section lands at the end of its subtree, the innermost heading above a line is the answer, and
  a preamble line or a stale line answers nothing.
* `apps/web/src/features/clusters/model/cluster-gather.test.ts` — a reference written into a
  middle section keeps exactly one blank line above the next heading, and lands after the
  subsections of the section it was aimed at.
* `apps/web/src/pages/ClusterBoardPage.test.tsx` — a material cited in 结论 and one cited in
  相关工作 each say their own section and link to `?section=…`; gathering with 相关工作 chosen
  writes the reference into that section and nowhere else, and the card follows; a tap on a card's
  link navigates (and the test fails with the fix removed), while a gesture that travels writes a
  position instead; and a gesture that starts on the background pans the canvas (this one fails
  with the fix removed too, which is how a test earns its place).
* Measured on the running application: the numbers in Consequences, with the workbench and the
  document screenshotted.
* `apps/web/.storybook/vitest.setup.ts` — jsdom has no pointer capture and no `PointerEvent` at
  all, so the suite stubs the first and the test writes a pointer event that carries its own
  coordinates: without that, every gesture in jsdom arrives with nothing to measure and looks
  like a drag.
* `pnpm verify` — the whole gate.
