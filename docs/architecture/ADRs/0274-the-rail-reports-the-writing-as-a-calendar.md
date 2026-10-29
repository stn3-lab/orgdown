# ADR-0274: The Rail Reports the Writing as a Calendar

* **Status**: Superseded by `ADR-0275`
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (fifth pass of the Mist
  comparison against the prototype)
* **Revises**: `ADR-0273` (the week card's content), `ADR-0267` (the rail's
  report as a week)
* **Scope**: `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/features/insights/model/insights.ts` (consumed, not changed),
  `packages/design-tokens/src/tokens.css`, `scripts/theme-toggle-probe.mjs`,
  `scripts/shape-probe.mjs`, `docs/design-system.md`

## Superseded

The calendar was built and shipped, then reversed on the same day: the reader
asked for a calendar, then asked for Apple Journal's Insights card instead, and
the second request described the card's *content* — a year's figure, a cadence
and a total — rather than a different chart. `ADR-0275` keeps the three figures
and drops the squares. This record stays as written because the reasoning about
what a rail can report is still the reasoning that produced the number, the
scope and the single link: only the drawing changed.

## Context

The rail's 回看 card said the week in a number: a count of records, the time
worked on a clock, and a line naming the span. Every one of those is true and
none of them answers the question a rail is in a position to answer from across
the room — *when* was the writing. A number over "本周" flattens a Monday of nine
records and a Sunday of one into the same ten, and a reader who missed three days
cannot see that they missed them.

The prototype's version of the card was seven daily bars. Seven is the span of a
report; it is not the span of a memory. GitHub's contribution graph is the
established form for this on a desktop: a year of days as small squares, weeks as
columns, density as shade, and a gap is a gap. The reader asked for exactly that.

There is already a model for it. `features/insights/model/insights.ts` builds a
Monday-first grid of `HeatCell`s from the repository's activity days, with four
levels of density and a `day: null` for days that have not happened, and
`/review/discover` draws it over twenty weeks. A second implementation in the
rail would be a second set of thresholds, and two thresholds eventually disagree
about what a full day is.

## Decision

### 1. The card is a calendar, not a number with a graph beside it

```
回看                                    ›
128 条记录
▪▪▫▪▪▪▫   ▪ = a day something was written on
▪▫▫▪▪▫▫     ▫ = a day nothing was
▪▪▪▪▪▫▪     (blank = a day still ahead)
近 15 周 · 专注 6 小时 40 分钟
```

The squares **are** the report. The number above them is the total they add up
to, and the line under them names the span and the clock. Nothing on the card
explains how to read it: a contribution graph is legible the first time it is
seen, and a legend under fifteen weeks would be bigger than the graph.

### 2. Fifteen weeks, because the rail is 138px of content

| Measure | Value | Why |
| :--- | :--- | :--- |
| Columns | 15 | `15 × 7 + 14 × 2 = 133px`, the most that fits the card's 138px of content width; sixteen needs 142 and would overflow. |
| Rows | 7 | Monday at the top, Sunday at the bottom. |
| Square | 7px | Large enough to be told apart at arm's length, small enough that a week is 7px of rail. |
| Gap | 2px | The smallest gap that survives a fractional device pixel ratio. |
| Radius | 1px | A square, not a chip. |

`RAIL_WEEKS` is a measure, not a history. The review page keeps its twenty weeks
because a page can be any width; the rail cannot. Both call `buildInsights`, so
the two calendars can never disagree about how full a day's square is.

### 3. Four steps over one accent, plus a neutral for nothing

The ramp is declared per appearance in `packages/design-tokens/src/tokens.css`
(`--app-heat-empty`, `--app-heat-1..4` → `bg-heat-empty`, `bg-heat-1..4`):

* **empty** — the plane's own ink at 6%; a day with no records. It has to be
  visible, because the days nothing was written on are half of what a calendar
  says.
* **1** — one record, the accent at its lightest step;
* **2** — two records;
* **3** — three or four;
* **4** — five or more, the accent at full strength.

The thresholds are `buildInsights`' own (`levelOf`), unchanged: 1 → 1, 2 → 2,
3–4 → 3, ≥5 → 4. The rail passes no tags, because it is asking about days; the
ranking of tags is the review page's question.

### 4. The window is the calendar's window

The count, the span line and the focus time are all counted over the **fifteen
weeks the squares cover** — not over the current week. A number scoped to one
week above a graph of months is two answers to one question, and the reader would
have to decide which one the card meant. The foot says `近 15 周 · 专注 …`, so the
scope is stated once, in the place a footnote belongs.

### 5. Days still ahead are drawn as nothing

`buildInsights` marks a cell after today with `day: null`. The rail draws that
cell with no fill at all — not the empty neutral. A future day is not a day
nothing was written on; it is not yet. The card is a report on the past, and a
column that fades out at the reader's own day says so without a label.

### 6. The calendar is hidden from assistive technology

The grid carries `aria-hidden="true"` and each cell a `data-activity-level` for
the probes. A screen reader would otherwise read 105 squares as 105 stops with
nothing to add: the card is already one link with a name (`回看`), the
total is already text above it, and the shape is decoration in the strict sense —
it repeats what the number says, coarsely.

## Consequences

* `theme-toggle-probe` measures the grid: fifteen columns, 105 cells, a 7px
  square, no overflow of the card's content width, at least one painted cell, and
  `--app-heat-empty` declared in both appearances. It prints the days written and
  the days still ahead.
* `shape-probe` gains the 1px radius in its closed set, named as *a day in the
  rail's activity calendar*. A radius outside the set fails by name.
* `AppSidebar.test.tsx` asserts the 105 cells, the level of today's square, the
  count of `future` cells, and the span line. Its seed moved from a fixed date to
  today, because a card scoped to a window that ends with the reader's own day
  rightly reports nothing for an entry from another season.
* `docs/design-system.md` describes the card as a calendar in the Chrome row, the
  heat ramp in §3, and the 1px radius in §5. The prototype's notes still describe
  seven bars: they record what the prototype did, not what the application does.
* The rail's other numbers did not move. `ADR-0267`'s dataset row still reports
  from the foot, and the card is still the first object in the rail (`ADR-0273`).

## Alternatives considered

* **Bars, seven of them.** What the prototype drew, and what the card did before.
  A week is a report about a week; the reader's complaint is that they could not
  see the shape of their months.
* **Twenty weeks, matching the review page.** Nineteen weeks fit; twenty need
  142px in a 138px column. Squeezing the square to 6px to fit the same number as
  the page would make the rail's squares harder to read than the page's, which
  inverts the point of drawing them small.
* **A tooltip per day.** 105 hover targets in a 133px square of rail, none of
  them reachable by touch, to restate what the card already says in a number.
* **A legend** (`无 · 少 · 多`). Three words wider than the graph, explaining a
  form the reader already knows.
* **Keeping the week's count above a calendar of months.** Two scopes on one
  card. The number is now the total of the squares above it.
