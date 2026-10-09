# ADR-0254: A Remembered Answer in a Test Is Dated From Today

* **Status**: Accepted
* **Date**: 2026-10-09
* **Deciders**: OrgDown maintainers (found by running `pnpm verify` while
  clearing the tree for the next stage: two tests that had been green since
  `ADR-0253` went red without a line of code changing)
* **Scope**: `apps/web/src/pages/InsightsPage.test.tsx`,
  `apps/web/src/pages/NotePage.test.tsx`; `ADR-0174` (the answer is kept, with
  the day it was made), `ADR-0170` (the same envelope), the same family as
  `ADR-0253` (which day the suite runs) and `ADR-0194` (which time zone it runs
  in)

## Context

The gate was run on **2026-10-09** and two tests failed:

```
FAIL src/pages/InsightsPage.test.tsx > themes nobody has named yet >
  shows the name a previous visit was given, without asking again
  Unable to find an element with the text:
  /由 codex 看出 1 个 · 2026年9月3日 周四 起的名字/u

FAIL src/pages/NotePage.test.tsx > the section this note may be missing >
  shows what a previous visit was told, without asking again
  Unable to find an element with the text:
  /由 codex 挑出 1 处 · 2026年9月3日 周四 比的/u
```

Both write the **same kind of file**: a remembered answer, in the envelope
`answer-memory.ts` owns, under the subject the question was about. Both dated
that answer `new Date(2026, 8, 3, 10, 0)` — the day they were written — and
asserted the line the page draws under the section, which names that day.

What makes the date matter is the envelope's own rule: an answer lasts
`memory.days` — **thirty** in all five stores that keep one
(`THEME_MEMORY_DAYS`, `GAP_MEMORY_DAYS`, `REVISIT_MEMORY_DAYS`,
`DISCOVERY_MEMORY_DAYS`, `SUGGESTION_MEMORY_DAYS`, `ADR-0174`) — and one older
than that is dropped when it is read, because a judgement about a workspace that
has been written in for a month is a judgement about a different workspace. On
the day the tests were written the fixture was inside the window; on 2026-10-09
it was **36 days** old, so the page read "nothing remembered", fell back to its
own rules, and the assertion could not find a line the page now has no reason to
draw.

Nothing about the application was wrong, on either day. This is `ADR-0253`'s
family — a suite whose result depends on the calendar rather than on the code —
with the *window* as the clock this time instead of the week boundary.

The shape that does not rot is already in the same two files: every other
fixture that writes one of these files dates it `new Date().toISOString()` (and
expects `formatJournalDay(toLocalDay(new Date()))` where a line names the day).
Those are testing the same memory through the same page, and they stayed green
on the day the two fixed here went red.

## Decision

### 1. A remembered answer a test writes is dated by counting back from today

`InsightsPage.test.tsx` already has the helper this needs — `dayOffset(n)`,
which `ADR-0253` §3 kept on purpose ("date-dependent *inputs* stay") — and the
naming test now dates its answer `dayOffset(-3)`, expecting
`formatJournalDay(dayOffset(-3))`. `NotePage.test.tsx` has no such helper and
counts the same three days back inline from `toLocalDay`; a previous visit is
the case both tests exist for, and three days ago says it without pinning the
year.

The number is not the point. What is decided is that **no test writes a day
down where a retention window will read it**: the day comes from the clock the
application reads, so the fixture is inside the window on every day the suite
runs.

### 2. The window itself does not change

Thirty days, and the fallback to the rules when nothing is remembered, are
`ADR-0174` and are right. The tests were measuring a page that had been left
unvisited for longer than the application promises to remember — a state the
page handles correctly, and a different assertion from the one these tests are
about.

## Consequences

* Both tests pass again, and they are date-independent rather than "green for
  the first month after they were written". Web is back to **2325** tests, all
  green; `pnpm verify` can be run on any day.
* The falsification was the failure itself: on 2026-10-09, at `HEAD` before
  this change, the two tests failed with the messages above, and they pass with
  it. No application file was touched.
* After the change, no fixture in either file writes a day down where a window
  reads it. Nothing now stops the next one from doing it.

## Named, not hidden

* **It was found by accident, again.** `ADR-0253` was found by running the suite
  on a Monday; this was found by running it on a day 36 after the fixtures were
  written. A green suite says "green on the day it was run", and this pair of
  records is the price of that sentence being true.
* **Only the window is covered.** A test that writes a day for something
  *without* a retention rule — an entry's timestamp, a clock interval, a
  calendar feed — is not covered, and usually should not be: those dates are
  inputs the test is about, and several of them are deliberately fixed
  (`packages/orgdown-core/src/journal/paths.test.ts` pins 2026-09-20/21 on
  purpose).
* **There is no guard.** `ADR-0245` could read a list of ids because the
  documents keep one in a shape a script can parse; what makes one of these
  dates wrong is a **window that lives in the feature's own store** (thirty for
  these two, thirty for revisits and discoveries, three for one of the
  patterns), and a check would have to know which store a fixture feeds. That
  is a reader's judgement today, and this record is where it is written down.
* **Nothing else was audited.** These two were found because the gate was run on
  the day their window closed. Whether a third fixture, in these files or
  another, is one day away from the same failure was not measured.

## Alternatives considered

* **Freeze the clock with fake timers.** Rejected: the page reads the memory
  through the same clock, so a fully frozen `Date.now()` makes the whole page
  read a frozen day — a larger change than the two fixtures, and one that would
  hide the window rule from the test rather than exercise it.
* **Date the fixture "today" instead of three days back.** Accepted as the same
  decision (the neighbour does it); not taken here because "a previous visit"
  is what the test name says, and three days back reads as one.
* **Extend the page tests to also cover the expired case.** Rejected as scope:
  that the section falls back to its own rules when the answer is stale is a
  rule of `answer-memory.ts` and is tested there, with `now` passed in
  explicitly — the shape that makes it date-independent by construction.
* **Shorten the window to fit the fixtures.** Rejected: the window is a product
  decision (`ADR-0174`), and a test may not move one.

## Compliance

* `apps/web/src/pages/InsightsPage.test.tsx`, `apps/web/src/pages/NotePage.test.tsx`
  (the two fixtures and their assertions).
* `docs/architecture/ADRs/README.md`.
* `pnpm verify` stays the gate — and it was run on the day that found this.
