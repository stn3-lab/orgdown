# ADR-0033: The Calendar Is Shaped Like Apple's

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers (directive: "日历的 ui 和操作你完全照搬苹果日历的")
* **Scope**: `apps/web` (`features/calendar`, `pages/CalendarPage`, `shared/lib/settings/calendar-sources.ts`), `packages/orgdown-core` (`org/stamps.ts` `rewriteStamp`), `F-OI-006`

## Context

The first calendar was a card grid with a list under it: correct about the data,
invented about the interface. Apple Calendar is the calendar most of the people
this product is for have used every day for a decade, and its structure is what
they expect — a column of hours, an all-day row, a red line where now is, blocks
(`ADR-0028`).

So the maintainer's decision is to stop inventing: **copy Apple Calendar's
structure and gestures**. This record says what was copied, what could not be,
and where the two differ on purpose.

## Decision

### 1. The four sizes, the toolbar, and the calendar list

* **Sizes**: day, week, month, year, offered as one segmented control in Apple's
  order, with `‹` `今天` `›` beside it and the period as the window's title.
* **Calendar list**: a list down the left with a coloured checkbox per source.
  Apple's list is a list of *calendars*; ours are the four kinds of thing a day
  holds — 计划, 截止, 日程, 时间记录 — because those are what this product's
  timeline actually contains (`ADR-0028`). Switching one off is how a user asks
  "just the meetings today" without a filter builder, and the choice is kept in
  the workspace (`calendarSources`), because it is a way of reading *these*
  notes.
* **Colours** are Apple's own: systemIndigo for appointments, systemTeal for
  plans, systemRed for deadlines, systemGray for recorded time — and red,
  always, for "today" and "now".

### 2. The grid: hours, an all-day row, and a red line

The day and week views are one column per day over twenty-four rows of one hour,
with hour labels straddling their rule in a left gutter, an all-day row under the
headings, and a red hairline with a dot at the current time in today's column.
The grid opens scrolled to 7:00 rather than to midnight.

What says *which day* rather than *which hour* — a task's `SCHEDULED:` and
`DEADLINE:` — lives in the all-day row, which is exactly where Apple puts an
all-day event, and the reason the earlier design was wrong: it drew a deadline as
a chip in a list instead of as a day.

Overlapping events share the column's width instead of covering each other,
which is the layout Apple uses and the only one where two meetings at nine are
two visible meetings.

### 3. The gestures, which are the other half of "照搬"

| Gesture | What it does | What it writes |
| :--- | :--- | :--- |
| Click an empty slot | Opens a dialog naming a one-hour event at that time | A new entry for that day: the title as its headline, the stamp under it |
| Drag a block | Moves it by the quarter hour, and sideways to another day | Rewrites that timestamp in place (`rewriteStamp`) |
| Drag its bottom edge | Changes how long it lasts | The same rewrite, with a new end |
| Click a day in the month | Selects it; its list appears under the grid | Nothing |
| Double-click a day | Opens that day | Nothing |
| Click a month in the year | Opens that month | Nothing |
| `＋` in the toolbar | Names an event on the selected day at 9:00 | The same entry a click on a slot writes |

Every one of those ends in an edit to a line somebody wrote, on the same undo
history as every other write: an appointment is text, so creating one is
writing an entry and moving one is rewriting a stamp. Nothing is stored twice
(`ADR-0002`).

### 4. Where it deliberately differs

* **Only appointments may be dragged.** A plan belongs to a task's planning line
  and a clock interval is a record of what happened; moving either from a
  calendar would be rewriting history, so those blocks are read-only. **The
  month obeys the same rule and now answers the same gesture**: a bar dragged to
  another cell rewrites that one timestamp, keeping its time of day — and a
  whole-day appointment stays a whole day, because a drag changes *when*, never
  whether something has an hour.
* **Plans and promises appear twice**, on the day a task starts and the day it is
  due, because those are two facts — Apple has one event per moment, and this
  product has two dates per commitment (`ADR-0029`).
* **The keyboard has its own way in**: `Enter` on a day column starts an event at
  9:00, `Space` selects a day in the month, `Enter` opens it. Drag is a pointer
  gesture and stays one; the dialog is the accessible path to the same write.
* **No external calendars yet.** Connectors stay where `ADR-0028` put them, and
  the ICS question is still open.

## Consequences

* The calendar reads as the thing people already know, which is the whole value
  of copying a design this well known.
* A drag is a text edit, so it is undoable, visible in Emacs, and invisible to
  the index until the next read — no new storage.
* The month's "select, then read below" behaviour answers "what is on the 17th"
  without leaving the month, which the earlier card grid could not.
* The reference is Apple Calendar itself, observed, rather than a document: the
  two research searches for it were interrupted, and this record says so instead
  of citing something that was not read.

## Alternatives considered

* **Keep the card grid and add the hour grid as another size.** Rejected: two
  grammars for one surface, and the grid is what makes a week readable.
* **Copy Apple's *calendars* literally** (iCloud/家庭/工作 as our sources).
  Rejected: OrgDown has no calendar accounts; its sources are the four kinds of
  item its files contain, and inventing accounts would be a store that is not
  there (`ADR-0002`).
* **Let the calendar create tasks rather than appointments** on an empty slot.
  Rejected: a task is not a moment; the task page is where tasks are made, and
  the promotion path (`ADR-0032`) is one word away.
* **A week that starts on Sunday** (Apple's default outside China). Rejected: the
  journal's own buckets start on Monday (`ADR-0007`), and the calendar and the
  files should agree.

## Compliance

* `apps/web/src/features/calendar/components/CalendarToolbar.tsx` — sizes, the
  period title, `‹ 今天 ›`, and the new-event button.
* `…/CalendarSourceList.tsx` — the coloured checkboxes.
* `…/CalendarTimeGrid.tsx` — hour grid, all-day row, now line, blocks, overlap
  layout, click-to-create, drag and resize.
* `…/CalendarMonthGrid.tsx` — the month, today's roundel, and the selected day's
  list; `…/CalendarYearGrid.tsx` — twelve shaded months.
* `apps/web/src/features/calendar/model/calendar.ts` — `layoutOverlaps`,
  `boxOf`, `snapMinutes`, `isAllDay`, `visibleItems`, `buildYear`.
* `packages/orgdown-core/src/org/stamps.ts` — `formatStamp`, `rewriteStamp`.
* `apps/web/src/shared/lib/settings/calendar-sources.ts` — the choice of sources.
