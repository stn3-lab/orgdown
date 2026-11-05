# ADR-0092: A Folded Outline Is a Ruler of the Document

* **Status**: Accepted, revised by `ADR-0108` and `ADR-0306`
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/note-outline/model/rail.ts`,
  `features/note-outline/components/OutlineRail.tsx`, `components/OutlinePane.tsx`,
  `pages/NotePage.tsx`); `shared/lib/ruler/dock-scale.ts` (extracted from
  `features/journal-navigator/model/timeline-ruler.ts`); `F-OE-004`; `ADR-0078` (the folded
  outline), `ADR-0034` (the timeline's ruler), `ADR-0069` (the pane); `docs/design-system.md`
  §7; `docs/research/references.md` R63–R65

## Context

`ADR-0078` gave the folded outline something to be — a rail rather than an empty column, so
that folding the pane leaves the outline one click away — and what it drew was a 44px card
floating at the head of the pane's place: an unfold button and one mark per section, **evenly
stacked**, 20px apart, each mark's length its depth.

Read in the running application, that shape is wrong in a way the drawing could not show on
paper. In the demo dataset the note 「间隔重复」 has five sections, so the folded outline was a
142px-tall pebble holding a button and five nearly equal dashes: with no axis, no reference to
the note and no line to stand on, a column of equal dashes reads as a **loading skeleton**.
Worse, it said the one thing that is not true about an outline — that every section is as far
from the next as every other one — because an even stack is a picture of how many sections
there are, not of where they are.

The rail has room for exactly one question, so it should answer the useful one: *where in this
note is each section?*

## Decision

### 1. The rail is the pane's own column, drawn narrow

Same surface (`bg-subtle`, `rounded-card`, `shadow-card`), same height
(`h-[calc(100vh-3rem)]`), same 35px header row with the hairline in the same place, and the
section count beside the unfold control — the pane's own header, drawn for a column this
narrow. The rail is 48px wide.

Measured in the running application: the pane is 208×852 at `x=1112` with a 35px header and the
fold control's centre at `y=93`; the rail is 48×852 at `x=1224` with a 35px header and the
unfold control's centre at `y=93`. **The button does not move** when the pane folds, so pressing
it and pressing it again is one gesture in one place — which is what Apple's sidebars guidance
is really asking for when it says to let people hide the sidebar and to give them a button for
it (R62), and what VS Code (R61) and Obsidian's ribbon (R65, "remains visible even when the
left Sidebar is closed") both do.

### 2. A mark is placed by the line its section is written on

A section's head is a line in the note; the rail is the note. So a mark lands at
`line / (totalLines - 1)` of the band, and two consequences follow:

* a heading written near the end of a note is drawn near the foot of the rail, so the rail
  mirrors the shape of the document rather than the length of the list;
* a stretch of writing with no headings in it is **visibly empty**, which is how a reader sees
  that a section is long before opening it.

Both editors that fold a rail do this. VS Code's minimap is "a high-level overview of your
source code, which is useful for quick navigation and code understanding" shown on the right of
the editor (R63), and its overview ruler renders a decoration "in the overview ruler" at "the
position in the overview ruler where the decoration should be rendered" (R64) — position is the
vocabulary, not order.

### 3. A lane is the floor under how close two marks may be drawn

A note of forty short sections has forty marks that want the same few pixels. `spread` pushes
them apart to a lane each (`MARK_LANE`, 14px), and then, if the run has been pushed past the
foot of the rail, brings the whole run back up from the end. A note that is mostly headings is
**squeezed evenly** (`height / (n - 1)`) rather than drawn over the edge: every section keeps a
place to click, and the rail gets dense, which is what such a document looks like.

### 4. Length is depth, colour is where the reader is, and there is a line to read them against

Unchanged from `ADR-0078`: a mark is 22px at the top level, 5px less for each step in, never
under 8px — `packages/orgdown-fixtures/corpus` writes eight levels down, and a mark that has
shrunk to nothing is a section that cannot be reached. The current section's mark is
`brand-primary`; the rest are `text-disabled`.

A 1px `border-default` line runs the whole band: the scale's own line, which the marks grow out
of. Without it the empty stretches are not "empty scale", they are nothing at all.

### 5. Pointing at a mark magnifies it and says what a mark cannot

The pointer magnifies the mark it is on and its neighbours with a falloff, and a card beside the
rail names the section and counts its lines (「把这套安排整理成模板 / 3 行」). The magnification
is not a new rule: it is the same "dock effect" the timeline's ruler has used since `ADR-0034`,
which this change **extracted** to `shared/lib/ruler/dock-scale.ts` so that two rails cannot drift
into two hand-feel sizes. The card carries the half a mark cannot draw — a length on the rail is
not a length of the note: two marks an inch apart are a paragraph and a chapter if one of them
runs a hundred lines.

The **lane**, not the mark, is the target (14px tall), so a three-pixel mark is still something
a hand can aim at; it is a `button` with an accessible name that carries its count
(「怎么安排，12 行」), and the mark the caret is in keeps `aria-current="location"`.

## Consequences

* Folding the pane now reads as the pane closing: the same corner, the same surface, the same
  hairline, the same button in the same place, and a ruler where the tree was.
* The rail answers "where in the note is this section" as well as "how deep is it", and its
  empty stretches are information — they are the parts of the note with no headings.
* The timeline's ruler and the outline's rail now share one definition of the dock effect, and
  the outline gained a document ruler that a future surface (a card feed's scroll strip, a
  reading view's progress rail) can reuse the same way.
* Folding gives back 160px of the 208px the pane occupies (it gave back 164px before).
* **Still open, and named**: the rail does not draw the reader's *scrolled* position. VS Code's
  minimap can be dragged by "the shaded area" that stands for the viewport (R63), and an
  outline could draw the same window — but the two surfaces a note has report their scrolling
  differently (CodeMirror scrolls its own scroller; the reading view scrolls the shell), and
  guessing from one of them would be a mark that means nothing on the other. The mark for the
  section the caret is in is what the rail says about the reader instead, and it says it in
  both.
* Like the pane, the rail is only drawn from `xl` up.

## Alternatives considered

* **Keep the even stack** (the shape `ADR-0078` drew). It is simpler and it fills the rail
  evenly, but the evenness is a fact about the *list*; the user's report was that it "looks like
  a loading skeleton", which is the same complaint in other words.
* **Draw a real minimap of the text** (VS Code renders the file's own glyphs at 4px). Our
  rendering path draws a note at reading size through a tokenizer; a second, sub-pixel renderer
  is a project of its own, and the positions it would carry are the positions this change draws
  directly.
* **An activity bar of icons** (Obsidian's ribbon, R65). There is one thing to show here, so the
  bar would be one icon; the ribbon exists where a workspace has many.
* **A band under the current section's mark.** Drawn and measured, in two forms: 3px wide on the
  scale's line it read as a bracket hanging off the mark, and full-width it read as a heavy
  pill behind the top of the rail. The tooltip's 「N 行」 says the same thing once it is asked
  for, and the rail stays quiet otherwise.
* **Keep the pebble's "only as tall as its marks" rule.** Reversed on purpose: at full height
  the emptiness is information, and the pane's silhouette is what makes folding read as the
  pane narrowing. It also stops the rail's height from depending on the number of sections,
  which is what made a five-section note look like a widget and a fifty-section note look like a
  column.
* **Give the marks a fixed x per depth** (an indent inside the rail). The pane already draws
  nesting as indentation with rules; a second, 48px-wide indent would be a smaller copy of the
  thing that folds away, and the reference rule for a sidebar is to keep the levels few (R62).

## Compliance

* `apps/web/src/features/note-outline/model/rail.test.ts` — marks land where the note writes
  them (a hundred-line note on a hundred-pixel rail is its own scale); two sections written on
  adjacent lines are separated by a lane; a run the document pushed past the foot moves up
  (`[72, 86, 100]`); six marks in forty pixels are squeezed to eight apart rather than drawn
  over the edge; a one-line note still draws every mark; nothing to draw and nowhere to draw it
  are both empty; a section's line count runs to the next heading, and the last one to the end;
  a deeply nested section keeps its depth.
* `apps/web/src/features/note-outline/components/OutlinePane.test.tsx` — the rail still draws one
  mark per section inside the same `nav "目录"` landmark with `aria-current="location"` on
  exactly one, still jumps on click and still asks for the pane back; a hundred-line note's
  marks are asserted at 0px, 153px and 306px of the assumed band (jsdom reports no layout); the
  tooltip appears only when it is asked for and carries the title and the line count.
* `apps/web/src/shared/lib/ruler/dock-scale.test.ts` — the magnification moved here with its
  cases (the mark under the pointer grows by the whole amount, neighbours less, past the
  neighbourhood nothing, the current one a size larger, capped by the rail). The timeline's own
  `journal-navigator/model/timeline-ruler.test.ts` and `components/TimelineRuler.test.tsx` still
  pass against the extracted module.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` dataset): the pane
  and the rail boxes and header heights quoted above; the five sections of 「间隔重复」 land at
  **0, 63, 380, 444, 761px** of the 803px band — five even steps would have been 0, 201, 402,
  603, 803; hovering the third mark showed 「把这套安排整理成模板 / 3 行」 with the mark and its
  neighbours magnified; the rail was screenshotted in both appearances and in the light theme
  the scale's line and the marks are the grey pair the tokens define.
* `pnpm verify` — the whole gate.
