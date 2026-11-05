# ADR-0108: A Folded Outline Is a Map of the Note

* **Status**: Accepted, revised by `ADR-0306`
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/note-outline/model/rail.ts`,
  `features/note-outline/components/OutlineRail.tsx`, `components/OutlinePane.tsx`,
  `pages/NotePage.tsx`); `F-OE-004`; `ADR-0092` (the ruler this amends), `ADR-0078` (the folded
  outline), `ADR-0069` (the pane); `docs/design-system.md` §7;
  `docs/research/references.md` R63, R67–R69

## Context

`ADR-0092` made the folded outline a **ruler**: one mark per section, placed by the line the
section is written on, its length its depth, a 1px `border-default` spine running the whole band,
a 14px lane per mark, the Dock magnification shared with the timeline, and a card beside it naming
the section and counting its lines.

That fixed the shape that came before it — five evenly stacked dashes, which read as a loading
skeleton — and it is still true that a mark's *place* is a fact about the note. What it did not fix
is how the rail reads **in the notes people actually have**. Read on the running application (the
`demo` dataset), the rail is 48×817 at `x=1224`, and the note 「间隔重复」 is 41 lines with five
sections: the marks are 22×3px in `bg-text-disabled` at `x=1230`, the current one is a
33×5px `bg-brand-primary` bar, and the remaining ~700px of the column is one hairline. Three
things follow, and each one is a fault of its own:

* the marks are **dust**. A 3px line at `text-disabled` (30% of `#ebebf5` on `#1c1c1e`) is the
  quietest thing on the screen, and it is the only thing on it;
* the rail **only draws the table of contents**. Forty-one lines of writing are on the rail as
  nothing at all: the rail knew where each section began and nothing about the text between them.
  A minimap is the opposite of this — it is "a high-level overview of your **source code**", not of
  its symbols (R63) — and what a reader wants from a column beside a document is the document;
* the current section was drawn by turning *the mark* into a saturated blue bar grown by 1.5×.
  A 33×5px rounded blue bar on a hairline is the shape a **scrollbar thumb** has, and that is how
  the folded rail read. Google's own navigation rail went the other way for the same reason: M2
  used "icon color, weight, and fill" to say which destination is active, M3 uses "a
  **pill-shaped active indicator**", and the rule around it is "The active indicator shows which
  page is being displayed … Use the active indicator only for the current open page" (R67).

## Decision

### 1. The rail draws the writing, not only the sections

A **run of consecutive written lines** is drawn as a block: as long as the run is, one step further
from the spine for each section it is written inside (3px a step, four steps deep, then it stops),
in `bg-text-secondary/25`. A blank line ends a run, and a heading is not a block — a heading is a
mark, and it is drawn in the layer above.

Both layers are laid out from the **same band**, by the same line-to-position arithmetic, so a block
and the mark above it cannot drift apart: the map is not a second drawing of the note, it is the
same drawing with the writing left in.

### 2. A block is a length, not a glyph

`ADR-0092` rejected "a real minimap of the text" as a second renderer, and that stays rejected. This
is not a renderer: a block carries no characters, no glyph widths and no font — it is the fact that
lines were written, from the line they start on to the line they end on. The scale is why the level
is runs and not lines: 41 lines on an 817px rail is 20px a line, which is *larger* than the text it
would be drawing.

### 3. The current section gets the pill the pane already draws

The section the caret is in is drawn the way the pane draws its current row (`ADR-0069`): a
`rounded-full bg-brand-primary/15` indicator **behind** the mark, inset 4px from the lane's edges,
with the mark itself `bg-brand-primary` inside it. The state is the indicator; the mark stays a
mark. Measured on the running application: the current lane's pill is 40×14 at `x=1228` and its
mark 33×6 at `x=1230`, while the other four marks are 22×4 at `x=1230`.

The lane stays the *whole width* of the rail (48×14), which is the target rule M3 states for the
same component: "The navigation item's target area always spans the full width of the nav rail,
even if the item container hugs its contents" (R67). The pill is inset; the target is not.

### 4. Depth is spent on two channels, and colour stops carrying it

Length is unchanged (22px at the top level, 5px less a step, never under 8px). Thickness is added:
4px at the top level, 3px one step in, 2px below that. One 5px difference per level in a 48px column
is a difference a reader has to measure; two channels is the same rule M3 wrote down when it
replaced "color, weight, and fill" with a pill — one channel was not enough (R67).

Resting marks are `bg-text-secondary` rather than `bg-text-disabled`. They are navigation, and the
disabled token was making navigation look disabled.

### 5. The header keeps the pane's two ends

The count goes to the head of the header row and the unfold control to its foot, which mirrors the
pane's own header (glyph, 「大纲」, count, control) at the ends a 48px column has. Measured: the
unfold control's centre moved from `x=1242` to `x=1255` with the rail's right edge at `x=1272` — as
close to the pane's fold control (centre `x=1303`) as a rail inside a centred row can be. `ADR-0092`
claimed only the vertical place (both controls at `y=93`), and that still holds; the horizontal
difference is the row's own centring, which is what giving 160px back costs.

### 6. The card is kept beside the rail, and repeats the mark

The preview card is still a card (title, and how many lines the section runs for), and three things
about it changed:

* it is **slid back inside the band** (`previewShift`): the card is centred on its mark, and a mark
  on the note's first line would otherwise draw half a card over the header;
* it carries the **same mark**, drawn at the same length and thickness, as its own glyph — the card
  and the tick it belongs to are recognisably one thing;
* it points at the rail with a caret, because a floating card three pixels from a rail is a card
  that may belong to anything.

## Consequences

* Folding the pane now leaves a column that reads as **the note**, not as an empty rail with ticks:
  in 「间隔重复」 the blocks step down the column wherever the note has writing, and the five
  sections are drawn as marks on top of them, the current one in a pill.
* A note of headings only (`F01-headlines`, the corpus fixture that writes eight levels down, eight
  headings on eight consecutive lines) draws **no blocks at all** — measured marks 22×4, 17×3, 12×2,
  8×2, 8×2, 8×2, 8×2, 8×2 — which is the honest reading of a note with no prose in it.
* The rail's input changed from a line count to **the note's own text** (`OutlinePane`'s `lines:
  number` became `text: string`), because the map is derived from the file rather than from the
  outline. It is still derived and not stored: one pass over the lines, memoised on `(text, entries,
  band)`.
* The map costs one DOM node per run of writing — hundreds for a long note, not thousands — and the
  heading layer is unchanged in count.
* **Still open, and named**: the viewport slider (VS Code's minimap can be dragged by "the shaded
  area", R63) is still not drawn, for the reason `ADR-0092` gave — the two surfaces a note has
  report scrolling differently, and one mark for both would be a lie on one of them. Also still
  open: multiple panes, and a rail wider than one lane per section.

## Alternatives considered

* **Keep the ruler and only redraw the material** (thicker, brighter marks, no map). Drawn and
  measured first: five marks at 30×4px in `text-secondary` on an 817px column is five brighter
  dashes. The emptiness was the complaint, not the pixel count.
* **Draw a line-by-line minimap.** Rejected on scale: a line of 「间隔重复」 would be 20px tall on
  the rail — the map would be bigger than the thing it maps — and it would need a second renderer
  (`ADR-0092`, Alternatives).
* **Draw one extent bar per section** (from a heading to the next heading). Drawn: the rail becomes
  a segmented progress bar, and a parent section's bar is cut short by its first child's, which says
  something false about the parent. A run of writing is a fact about the file; a section's extent is
  a fact about the outline, and the outline is what the marks are for.
* **Put the section count in a badge on the unfold control** (M3 does exactly this in a compact
  rail, R67). Two places for one number: the count already has the head of the header row, where the
  pane puts it.
* **Indent the marks by depth as well** (a third channel, and the same channel the pane's tree
  spends). A 48px column has room for a step of 3px in the map's blocks; marks that staircased as
  well would be the tree drawn sideways in the space the tree was folded out of (R62: no more than
  two levels in a sidebar).
* **Draw the caret's section the way the pane draws a *hovered* row.** The pane's current row is a
  pill with `font-medium`; a rail has no font, so what is left is the pill — which is what this
  change uses.

## Compliance

* `apps/web/src/features/note-outline/model/rail.test.ts` — thickness spends depth in the second
  channel and stops at 2px; a run of written lines is one block of its own length (`[1, 2]` and
  `[5, 1]`, 20px of a 50px rail); a block steps in for each section it is inside, and stops stepping
  rather than walking out of a 48px rail; a single written line in a 200-line note keeps the floor
  height instead of disappearing; a note with no writing draws no blocks; a card at either end of
  the band is slid back inside it, and a card taller than the band is centred.
* `apps/web/src/features/note-outline/components/OutlinePane.test.tsx` — the rail draws four blocks
  for four written lines at `left` 9/12/15/18px (one step each), in a layer that says it is
  decoration; the current section carries the pane's own indicator (`bg-brand-primary/15`) and
  exactly one of them; the card for a mark at the head of the document is translated back inside the
  band (`translateY(calc(-50% + 31px))`); the earlier cases (marks by line, one lane per section,
  `aria-current="location"` on one mark, the tooltip's title and line count, unfolding) still pass.
* Measured on the running application (`docs/guides/ui-probes.md`, the `demo` and `corpus` datasets):
  the rail 48×817 at `x=1224` with the spine at `x=1230`; 「间隔重复」's marks at `y=111, 174, 491,
  555, 872` of the 817px band with the current lane's pill 40×14 at `x=1228`; the deep-headline
  fixture's eight levels drawn 22×4 → 8×2; the unfold control's centre at `x=1255, y=93`; the rail
  screenshotted dark, light and under the pointer, with the card's title and 「N 行」 read off the
  screen.
* `pnpm verify` — the whole gate.
