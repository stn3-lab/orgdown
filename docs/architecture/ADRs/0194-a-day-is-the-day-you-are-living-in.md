# ADR-0194: A Day Is the Day You Are Living In

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (a defect the clock found)
* **Scope**: `examples/word-count/plugin.mjs`,
  `apps/api/src/plugins/example.test.ts`, `apps/api/src/calendar/ics.test.ts`,
  `packages/orgdown-core/src/journal/file.test.ts`,
  `apps/web/src/features/note-history/components/NoteHistoryDialog.test.tsx`,
  `apps/web/src/pages/TasksPage.test.tsx`, `docs/guides/writing-a-plugin.md`;
  `ADR-0007` (the journal's local day), `ADR-0030` (a day belongs to an entry),
  `ADR-0136` (a schedule is local days), `ADR-0152` (the machine's record)

## Context

`pnpm verify` failed at 00:0x local time, on a test that had passed all evening:

```
✖ the example plugin answers its daily turn, and the host decides when that is
  actual: '每天一次：今天是 2026-09-16。…'
  expected: /2026-09-17/
```

The **shipped example** — the protocol's executable specification (`ADR-0134`) —
computed "today" as `new Date().toISOString().slice(0, 10)`. That is the obvious
spelling and it is the UTC day: in UTC+8 it names *yesterday* until 08:00, and
west of UTC it names tomorrow through the evening. The application means the day
you are living in when it says a day (`ADR-0007`); the scheduler decides "has
this cadence come round" in local days (`ADR-0136`); the activity record is filed
under a local day (`ADR-0152`).

Two things made it worse:

* the test beside the example had **copied the same expression** to build its
  expectation, so the two agreed with each other and neither agreed with the
  application — it passed for sixteen hours a day and failed for eight;
* looking for the same shape elsewhere found four more places where a fixture
  was pinned to a UTC instant or a fixed hour and only passed in the timezone
  this machine happens to be in (an ICS `UNTIL`, a journal fixture's `:CREATED:`,
  a version's timestamp in the history dialog, and an activity stretch at
  "10:00 today" — which is in the future before 10:45).

## Decision

### 1. The example computes the local day, and says why

`examples/word-count/plugin.mjs` builds `YYYY-MM-DD` from
`getFullYear()/getMonth()/getDate()`, with the comment that names the trap and
the record that explains it. A plugin author copying this file — which is what
the examples are for — copies the right rule.

### 2. Tests compare against the application's own rule

The example's test asserts the sentence against `localDayOf(new Date().toISOString())`
— the function the host and the journal use — rather than re-deriving a day. A
test that computes its expectation its own way is a second opinion about the
rule under test.

### 3. The suite passes in any timezone

The four fixtures above were changed to be independent of where the machine is:

* the ICS rule's expectation now asserts the days that **cannot** be otherwise
  and the length the rule can have (the `UNTIL` is an instant and an occurrence
  is local, so the last day legitimately differs east and west of UTC+8);
* the journal fixture builds `:CREATED:` from a local moment, because the
  headline's time prefix is stripped only when it matches in the reader's
  timezone;
* the history dialog's version is a local moment, so `09:15` reads as `09:15`;
* the activity tests **freeze the clock at noon today**: the page reads *today's*
  record and *today's* clocks (`useTimeTracking`), so "10:00 today" is only a
  stretch that has been lived after 10:45 — and a stretch that runs up to "now"
  changes its own length with the moment the suite runs. A day's record can only
  be tested against a day that has stopped moving.

## Consequences

* **Measured**: `TZ=Pacific/Kiritimati pnpm -r test` — every package passes
  (core 682, web 2230, api 365, …). Before this record the same command failed
  five tests: the example, an ICS rule, a journal fixture, the history dialog
  and two activity tests.
* **Falsified the other way**: putting `toISOString().slice(0, 10)` back into the
  example fails `example.test.ts` (that is the failure this record starts from).
* **The guide says it too**: the scheduled-trigger section of
  `docs/guides/writing-a-plugin.md` tells authors that `input.capture.day` is a
  local day and that a date they compute themselves must be one as well.
* **Named, not hidden**: the ICS assertion is now weaker than "September 1–3" —
  deliberately, because the stronger version is only true in some timezones; the
  activity tests freeze the clock and put it back; and nothing here changes what the application does —
  the only behaviour that changed is the example's, which is the one that was
  wrong.

## Alternatives considered

* **Pin the tests to `TZ=UTC`.** Rejected: the machine's timezone is part of the
  environment the application runs in, and a suite that hides it would hide the
  next mistake of this kind; a user in Kiritimati is not an edge case.
* **Leave the example as it is and relax its test.** Rejected: the example is
  what authors copy, and the test was the only thing that noticed.
* **Change the application to use UTC days.** Rejected: `ADR-0007` is about the
  day a person lives in — a journal written at 00:30 belongs to that night, not
  to yesterday because UTC says so.
* **Make `input.day` carry the host's day to every plugin.** Rejected for now:
  it is already there for a capture (`input.capture.day`), and a scheduled run
  has no entry to hang a day on; the rule is the same one this application
  documents everywhere else.

## Compliance

* `apps/api/src/plugins/example.test.ts` — the shipped plugin's sentence is
  compared with `localDayOf`, and its produced file names the same day
  (**fails with the UTC expression**).
* `apps/api/src/calendar/ics.test.ts` — the rule stops where the `UNTIL` is, in
  any timezone.
* `packages/orgdown-core/src/journal/file.test.ts` — a planning line is kept and
  a generated time prefix is stripped, in any timezone.
* `apps/web/src/features/note-history/components/NoteHistoryDialog.test.tsx` —
  a version taken at 09:15 reads as 09:15.
* `apps/web/src/pages/TasksPage.test.tsx` — the machine's stretch is offered
  whatever the hour.
* `TZ=Pacific/Kiritimati pnpm -r test` — the whole suite, somewhere else.
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
