# ADR-0281: The Review Is One Page With Three Readings

* **Status**: Superseded by `ADR-0288`
* **Date**: 2026-10-29
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0266` (回看 as a destination — the address is unchanged; this
  record gives its three readings one frame)
* **Scope**: `apps/web/src/pages/ReviewPage.tsx`,
  `apps/web/src/features/review/panels/TimePanel.tsx`,
  `apps/web/src/features/review/panels/OrganisePanel.tsx`,
  `apps/web/src/features/review/panels/DiscoverPanel.tsx`,
  `apps/web/src/features/review/panels/TimePanel.test.tsx`,
  `apps/web/src/features/calendar/components/CalendarToolbar.tsx`

## Context

回看 is one destination (`/review/:view`) with three readings of the same
records — the time they spent, what nobody came of, and what is emerging. The
three panels had grown their own page frames: each drew a `PageShell` and, in the
time reading, the calendar drew a toolbar with the period as an `<h1>`.

The result was a page whose title changed shape as the reader moved between
readings, and a card that could show **two** level-one headings at once — 回看
and 九月 — which is the one thing a document outline must never do.

## Decision

### 1. The page owns the frame; the readings own the body

`ReviewPage` draws `PageShell`, `PageToolbar` and `PageHeading`, and hands the
body to whichever panel the address names. The panels no longer import
`PageShell` or `PageToolbar`; `TimePanel` returns the calendar and its columns,
`OrganisePanel` and `DiscoverPanel` return a `PageBody` of their own, because
their content has its own measure and the page's heading already sits above them.

The toolbar carries the page's name and the week it is about — `回看` with
`本周 · 10月20日 – 10月26日` beside it — in the same 46px strip every other page
uses (`ADR-0268`). It does not scroll: the readings scroll under it.

### 2. The three readings are tabs in the toolbar

`/review/time|organise|discover` are three `NavLink`s at the toolbar's right
edge, each a 28px pill (`ACTIVE_PILL_CLASS` when current, `QUIET_CHOICE_CLASS`
otherwise). They are addresses, not state: the reading survives a reload, can be
linked to, and the back key walks through the ones the reader visited.

They are tabs rather than a second margin (as settings has, `ADR-0279`) because
there are three of them and they are peers of one page — a margin of three names
would be a column of almost nothing.

### 3. The calendar's period is a heading inside the page, not a second one

The calendar's toolbar became a row **inside** the time reading:
`data-calendar-toolbar`, the page's gutter, and the period as an `<h2>` in
`text-h2-d`. The row wraps: below `lg` the period takes its own line and the six
controls flow under it, which is the shape a phone's calendar has and the fix for
a period that had been squeezed to vertical text at 320px (`ADR-0142`).

A period is a label on what is on screen, not the name of the screen: 回看 is the
page, 九月 is what the page is showing.

## Consequences

* One `h1` per page, in every reading, and the document outline has the same
  shape whether the reader is looking at a week or at a list of proposals.
* The header does not move between readings, so the toolbar's controls are where
  the reader left them.
* Every panel is now a body-level component and can be tested without a frame.
  `TimePanel.test.tsx` asserts the period is a level-2 heading inside
  `[data-calendar-toolbar]` rather than a level-1 page title.
* The stats above the month grid, the numbered proposal ledger and the single
  lead discovery are **not** decided here; they belong to the readings
  themselves.

## Alternatives considered

* **Keeping a frame per panel.** Three frames for one page is three chances for
  the strip's height, gutter and title scale to drift apart — and it had already
  produced the second `h1`.
* **A margin of readings, as settings has.** Three names in a 180px column is a
  column of emptiness beside a wide calendar.
* **Putting the reading switcher in the notification corner or the rail.** The
  rail's 回看 card is the way *into* the destination; which reading is open is a
  page-level question, and belongs inside the page.

## Compliance

* `TimePanel.test.tsx` looks for the period at `level: 2` inside
  `[data-calendar-toolbar]`.
* `content-surface-probe` measures the review's sections and their ledgers as
  continuous rules on the page sheet.
* `theme-toggle-probe` counts the working routes that share the toolbar, card and
  theme contract, and the review's three readings are among them.
