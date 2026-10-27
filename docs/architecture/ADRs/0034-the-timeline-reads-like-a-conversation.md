# ADR-0034: The Timeline Reads Like a Conversation, With a Minimap Beside It

* **Status**: Accepted, **superseded in part**: §1 (an entry is a turn, not a card) is
  superseded by [ADR-0122](0122-an-entry-is-a-card-and-the-moment-is-on-it.md); §2 (the ruler
  beside the stream) stands
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers (observation: the agent window's own transcript is the right shape for a timeline)
* **Scope**: `apps/web` (`widgets/journal-stream`, `pages/JournalPage`, `features/journal-navigator`), `F-CI-001`, `F-DP-004`

## Context

The timeline was drawn as a stack of cards: rounded rectangles on a grouped
background, one per entry, each with a footer carrying its commands. That is the
shape of a *list of documents* — the shape the notes list wants — and it is the
wrong one for a stream of short thoughts. A day of ten captures became ten boxes,
the eye bounced between their borders instead of down the text, and the width of
a card said nothing about what was in it.

The observation that started this record: the window the user does their work in
— an agent's transcript — already reads the way a timeline should. Turns on the
page, small print above each one saying when and what it was, commands that
appear when you point at them, and **a mark down the left for every turn, with a
preview behind the pointer**. (§3 revises what those marks are: the rail became a
ruler of days, which is the question a journal asks and a transcript does not.)

## Decision

### 1. An entry is a turn, not a card

On the timeline an entry is: a muted line of small print (the time, where it was
captured, how many things point at it), the text itself at reading size on the
page background, and a row of commands that appears on hover or focus. No
border, no shadow, no card.

Days are separators, not headings: a small, muted date with the day's count when
the section is folded — the same job a chat's date divider does.

Cards remain where a card is right: the notes list, the task rows, dialogs. The
stream is the one place where the unit of reading is a paragraph of somebody's
day rather than a document.

### 2. Beside the stream stands a ruler

`features/journal-navigator` draws **time as a scale** (`timeline-ruler.ts`):
every day of the loaded span has a graduation, newest at the top, so the ruler
mirrors the page instead of being a second axis to learn.

* **the graduations are evenly spaced** — one lane per day, the same distance
  apart whether anything was written or not. That is the whole point: a gap in the
  journal has to look like a gap. Three weeks away from it are three weeks of
  empty ticks, and the shape of a year — a dense autumn, a quiet February — is
  visible without reading a date;
* **a month and a year are drawn longer** (`rankOf`: 10px for a day, 18 for the
  first of a month, 26 for the first of a year), because a scale says which unit
  it is dividing by;
* **a day something was written on is drawn in its own colour and thickness** —
  amber and three pixels against the one-pixel grey of an empty day — so "where
  did I write" is answered by the shape of the column rather than by reading it;
* **the reader's position is marked**: the graduation whose records have passed
  the reading line (about 40% of the scrollport) is drawn solid and a size larger
  for as long as it is the active one (`ACTIVE_SCALE`), with the transition
  carrying the eye from one tick to the next while the stream moves, and the
  ruler follows the scrollport the shell actually scrolls
  (`Layout`'s `[data-main-scroll]` content viewport);
* **pointing at a graduation magnifies it and its neighbours** — the dock effect,
  by index distance rather than pixel distance, so a one-pixel mark becomes
  something a hand can aim at — **and opens a preview**: the day (or the range of
  days the graduation covers), how many records are in it, and their times and
  first lines, which is the same shape as the stream beside it;
* **clicking scrolls that day's records to the middle** of the viewport. A day
  nothing was written on has nowhere to go, so it is not a target: it is a mark
  on the scale;
* **the graduations do not move while they are pointed at.** Every tick lives in
  a lane of its own, and both the dock and the active size are `transform`s on the
  line inside that lane, so the geometry the pointer aimed at is the geometry it
  stays on. This was measured, not assumed: with the size applied to the marks
  themselves, hovering one slid it 15px to the left and grew the board from 85 to
  91 pixels, which put the pointer on a different mark than the one it entered;
* **the rail is pinned to the window** (`fixed`, drawn at the x its column
  measured, a fixed height, centred on the window) rather than sitting in the
  text: "where am I" is a question about the window, and a rail that slides away
  with the stream answers it only while nothing moves. Sticky was not enough —
  the padding under the stream still dragged the rail up by 32px at the end of the
  page — which is the same lesson the shell's own rail learned in
  `design-system.md` §Scrollport. Because a rail outside the flow is no longer in
  the page's scroll chain, **the wheel over it is handed to the column by hand**
  (a native, non-passive listener on the rail), so the wheel over the rail still
  scrolls the stream;
* **a span longer than the window is re-grained, not truncated**: the ruler is
  built for `lanesFor(viewportHeight)` graduations, and a longer span is sampled
  every *n*-th day — with the months, and failing that the years, always kept,
  because those are the structure a reader orientates by. A leftover that still
  does not fit is squeezed (`scaleY(available / natural)`, floored at 0.4).
  Graduations are clipped by an inner wrapper rather than by the rail, so a
  preview that opens *beside* one is not cut off by the very rail it belongs to.

Each graduation is a button named after the day it stands for (`9月14日 周一，2 条记录`),
so the ruler is a list to a screen reader rather than a picture: the preview is
what a sighted reader gets instead of the same words in a tooltip. An empty day
carries no button, because there is nothing behind it to act on.

### 3. Revised: the minimap became a ruler

This section's predecessor was a **minimap**: one mark per entry, as wide as the
entry was long, and a taller gap where a day began. It answered "where am I in
this text". The maintainer's revision names the other question — "where am I in
time" — and the marks that answered the first one answer it badly: a mark's width
carried how much was written, so a week of nothing and a week of one short note
looked the same, which is exactly the fact a journal's own view has to show.

What was kept is everything that made the rail usable: the dock magnification,
the preview, the pinned position, the wheel hand-off, the lanes that stop a
pointer's target from moving. What changed is only what a graduation means — a
**unit of time** rather than a unit of text — and the cost is stated plainly: the
ruler no longer says how long any single entry was. The review of a period
(`ADR-0035`) and the day outline are where that question belongs.

## Consequences

* A long timeline can be travelled in one gesture: the rail says where the busy
  stretches are, and the preview says whether to go there.
* The commands are quieter — present on hover, absent while reading — which is
  what makes a stream of entries read as a stream.
* The rail adds a button per graduation to the page, which made several existing
  tests ambiguous ("a button named 买了燕麦奶" now matched the turn and its mark).
  They were tightened to the entry card, which is what they were testing; the
  ambiguity is inherent to having a navigator, not a bug in it.
* The ruler is built from the entries the page has **already loaded**
  (`JournalPage` grows the stream as the reader scrolls), so it can never mark a
  day the page is not showing — and, because the span is measured from the loaded
  entries, the scale grows as the stream does rather than pretending to know the
  whole history.
* A scale of days makes the *span* visible and the *volume* invisible: two weeks
  of reading and two weeks of a hundred notes draw the same ruler, with only the
  colour saying which is which. That is the trade §3 records, and the reason the
  preview lists the records of a day rather than drawing them.
* Days between the first and the last loaded entry are all drawn, so a workspace
  whose oldest loaded entry is years back asks the ruler to draw years of days;
  `MAX_TICKS` and the sampling in `buildRuler` are what keep that a scale.

## Alternatives considered

* **Keep the cards and only add the rail.** Rejected: the rail exists because the
  stream is read as a stream; the two halves of that are one decision.
* **A mark per day rather than per entry.** Rejected: the preview is the point of
  the rail, and a day's preview would have to summarise several thoughts — which
  is a different feature (the day outline already does it). **Reversed in §3**,
  where the maintainer asked for a *scale*: the preview now carries the day's
  records (their times and first lines) rather than one entry's prose, which is
  enough to recognise a day by and no longer asks the marks to mean a length.
* **A mark per entry with uniform widths.** Rejected: uniform marks carry no
  information, and the whole value of a minimap is that length reads as size.
  **Reversed in §3** for the same reason: what carries information in a ruler is
  *position and colour* — how far apart two things are, and whether there is
  anything there at all.
* **Draw the rail inside the scrollable stream** (so it scrolls away). Rejected:
  "where am I" is a question about the window, not about the text.
* **A scrollbar with tick marks.** Rejected then as decoration on a native
  scrollbar, which cannot carry previews. **Reversed in §3** as a *ruler*: the
  objection was to the scrollbar, not to the ticks — a scale whose graduations
  are days, months and years is the one thing a scrollbar can never be, and the
  maintainer asked for exactly that.

## Compliance

* `apps/web/src/features/journal-navigator/model/timeline-ruler.ts` — `rankOf`,
  `graduations`, `buildRuler`, `lanesFor`, `activeTickAt`, `dockScale`.
* `apps/web/src/features/journal-navigator/components/TimelineRuler.tsx` — the
  ruler, the preview, the scrollport listener, the wheel hand-off, the jump.
* `apps/web/src/widgets/journal-stream/JournalBlock.tsx` — the turn: meta line,
  text on the page, hover commands.
* `apps/web/src/pages/JournalPage.tsx` — the marks, the column beside the rail,
  and the day separators.
* `docs/design-system.md` — the Chrome row's sibling: how a stream is drawn.
