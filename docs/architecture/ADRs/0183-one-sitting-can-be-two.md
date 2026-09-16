# ADR-0183: One Sitting Can Be Two

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B3`, "把一条拆成两条")
* **Scope**: `packages/orgdown-core/src/org/clock.ts` (`splitClockInterval`),
  `apps/web/src/features/time-tracking/{hooks/use-time-tracking.ts,components/ClockRecordsDialog.tsx,model/clock-input.ts}`,
  `apps/web/src/features/task-views/components/TaskPanel.tsx`,
  `apps/web/src/pages/TasksPage.tsx`, `scripts/clock-corrections-probe.mjs`;
  `ADR-0028` (a clock is a line), `ADR-0147` (the corrections),
  `ADR-0182` (the other correction, and the same row)

## Context

A timer started before a conversation and stopped after it covers **two pieces of
work**, and one `CLOCK:` line attributes the whole of it to whichever task is on
top. The backlog's `B3` kept that as the other half of "moving an hour": *"把一条
拆成两条"*.

The hand-fix is worse than it sounds — correct the line's end, then 「补一条」 for
the second half with the times retyped — and it is the kind of arithmetic that
ends up wrong. The writers already model a clock line as the unit
(`ADR-0028`): what was missing was a way to make one into two.

## Decision

### 1. `splitClockInterval` replaces the line, in place

`splitClockInterval(content, clockLine, middle)` writes the two halves **where the
one line was**, in that order, at the original line's own indentation, each with
its `=> H:MM` derived from its own two moments.

Two refusals, both about not writing something a reader cannot add up:

* **a moment that is not strictly inside the interval** — a half of zero minutes
  is not a split, it is the same record twice;
* **a line that is not a finished interval** — a clock still running has no end to
  split at, and that is what the stop button is for.

Appending the halves to the end of the drawer was the tempting implementation and
it is wrong twice over, which the tests say in two different ways: the indentation
comes from the *heading* rather than from the clock line, and a logbook reads in
the order the work happened — the wrong order is the one thing a logbook is for.

### 2. The interface offers it on the row, with a guess it calls a guess

Every finished interval in the record dialog (and in the task panel's copy of it)
gains **「拆开…」**, which opens one `datetime-local` input — the moment where the
first piece ended — filled in with **the middle of the sitting**
(`middleOfInterval`, rounded to the minute, because the control cannot say half of
one). The sentence above it says what the field is; the app knows the sitting
covered two things only because the user said so, and has no idea where the break
was. A moment outside the interval is refused with a sentence rather than written.

## Consequences

* **Measured on the running application** (`scripts/clock-corrections-probe.mjs`,
  the demo workspace): an hour recorded on 清空收件箱, moved to 挑一件下周要试的事
  (`ADR-0182`), then split there — the form opened on **09:23** (the middle of
  09:00–09:45), and saving 09:20 left two intervals, ending 09:20 and 09:45.
* **The core tests fail against the appending implementation** (in two ways:
  indentation, and the order of a logbook with a later interval after it), and the
  page test covers the wiring from 「拆开…」 to the file.
* **`B3`'s line is closed**: both corrections of a recorded hour — move it to
  another task, split it in two — are in the interface. What is left of `B3` is
  the reporting half (`CLOCKSUM`, splitting time by tag or project).
* **Named, not hidden**: a running clock offers no split (there is no end to split
  at); the split cannot be **merged back** in the interface (undo does that, and
  one `Cmd+Z` is the merge); the middle is a single moment rather than two
  editable ends, so the halves' outer ends cannot be changed in the same gesture
  (that is 「保存」 on each row afterwards); and nothing checks that the two halves
  do not overlap something else already recorded (`ADR-0147` §3's standing
  boundary).

## Alternatives considered

* **Split by correcting the line and adding a second one** (what a user does by
  hand). Rejected: it is the arithmetic this exists to remove, and it leaves the
  order of the logbook to whoever retypes the times.
* **Append the two halves to the drawer.** Rejected: wrong indentation, wrong
  order, and the tests say so.
* **A form with all four ends** (start, middle, end, and the two halves' outer
  ends). Rejected for the row: the common case is "the break was at 09:25", and
  the row already has a save button per half once it exists.
* **Refuse a middle that is not a whole minute.** Rejected: the input cannot hold
  one, so the refusal would be unreachable, and a rounded minute is what every
  other value in this dialog is.

## Compliance

* `packages/orgdown-core/src/org/clock.test.ts` — the halves in place and in
  order, with the later interval still after them (**both fail against an
  appending implementation**), the three refused moments, and the two refused
  lines.
* `apps/web/src/features/time-tracking/model/clock-input.test.ts` — the middle,
  rounded to the minute.
* `apps/web/src/pages/TasksPage.test.tsx` — 「拆开…」 opens on the middle, saving
  writes both halves to the file with their own durations, and a moment outside
  the sitting is refused with a sentence and no write.
* `node scripts/ui-probe.mjs scripts/clock-corrections-probe.mjs --seed demo` —
  the measurement in Consequences.
* `pnpm verify` — the whole gate.
