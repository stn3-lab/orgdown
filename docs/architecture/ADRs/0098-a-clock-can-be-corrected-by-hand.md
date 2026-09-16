# ADR-0098: A Clock Can Be Corrected by Hand

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/time-tracking/components/ClockRecordsDialog.tsx`, `model/clock-input.ts`,
  `hooks/use-time-tracking.ts`, `pages/TasksPage.tsx`); `F-TPM-007` AC2.1/AC2.2; `ADR-0028` (a clock
  is a `CLOCK:` line), `ADR-0097` (the report reads those lines), `ADR-0002` (the file is the truth)

## Context

The writers for correcting time have existed since `ADR-0028`: `writeClockInterval` can rewrite one
`CLOCK:` line or add one, and `discardClock` can remove one. **No page reached them.** So the two
acceptance criteria that ask for a way to fix a mistake were met only by opening the file in
another editor — which is exactly the thing this application exists to make unnecessary.

Two failures are common enough to name, and both make every number below them wrong:
a clock stopped at the wrong moment (the meeting ran long, the user came back after lunch), and a
clock that was never stopped at all.

## Decision

### 1. One dialog per task, opened from the row's own menu

The records live behind 「计时记录…」 in a task row's 「更多」 menu — the same menu that already
holds 「日期…」 and 「打开源文件」. The task list is where a clock is started (`ADR-0028`), so it is
where one is corrected.

It is **one dialog for the page**, opened by the row it is about, exactly like the dates dialog: the
intervals belong to a file, and a dialog per row would be a form per row.

### 2. The intervals are read when it opens

`useTimeTracking` gains `intervalsOf(task)`, which reads the document and asks
`taskClockIntervals` — the same function the totals use, so the dialog lists what the row's number
was made of (a task's own drawer **and the steps written under it**, not every clock that happens to
be below it in the file).

Nothing about intervals is carried in the list: a page that loaded every clock of every task to
draw a list of totals would pay for a dialog nobody opened.

### 3. The two ends are the platform's control, and a bad pair is refused

`<input type="datetime-local">` — a hand-written picker would be a second date interface in an
application that already has the calendar's. `model/clock-input.ts` holds the conversion, because
the two sides disagree about almost everything: the input works in local time with no zone, wants
`YYYY-MM-DDTHH:MM`, and a half-typed value is **not a moment** — the caller is told so rather than
handed the epoch, because a clock corrected to 1970 is worse than a clock left alone.

An end before its start is refused in the dialog, with the reason on screen. A negative interval is
a line no reader can add up; writing one and then explaining it later would be the wrong order.

### 4. A correction is a write like any other

Both actions go through `editDocument` — the read-modify-write the hook already uses for start and
stop — so a corrected clock is **one undoable step** and lands in the same file the clock was
written in. The dialog says so in one line: 「改这里就是改文件里那行 CLOCK，可以撤销。」

## Consequences

* `F-TPM-007` AC2.1 and AC2.2 are met: a wrong end time and a clock that should not exist are both
  fixable where the task is.
* The report (`ADR-0097`) is now fed by numbers a user can correct, which is the difference between
  a report that is merely derived and one that can be trusted.
* A dialog is a form for the two ends and nothing else. Moving a clock to another task, splitting
  one into two, or adding a missing interval for a meeting that was never clocked are all
  **still open** — the first would be a write into a second document, and the third is the
  "add one" branch of `writeClockInterval`, which the dialog does not offer yet.
* `pnpm verify` remains the gate.

## Alternatives considered

* **Correct the clock in the entry** (the timeline card or the note page, next to the `CLOCK:` line
  it is). Truer to where the line is, and harder to find: the user who notices "that entry is
  1:15, it should be 2:15" is looking at a task list, not at a three-week-old journal entry.
* **A free-text editor for the interval.** The file is text and the user could type `[2026-09-14 Mon
  09:30]--[…]` by hand — a second parser in the interface, and one that would accept lines this
  application's own reader cannot add up.
* **A duration field instead of two instants.** "It took 45 minutes" does not say *when*, and the
  file records when; inventing the start would put a time in the file that nobody wrote.
* **Edit the totals instead of the clocks.** The number is derived (`ADR-0097`); editing it would
  mean storing it, which is the second store `ADR-0002` forbids.
* **Let the dialog also add an interval.** The writer supports it, and the form for "a meeting that
  was never clocked" needs a task and a day in mind that this dialog's user does not have — a
  separate, deliberate step.

## Compliance

* `apps/web/src/features/time-tracking/model/clock-input.test.ts` — a moment is written the way the
  input reads it, padding included; it round-trips; a half-typed value is `null` rather than the
  epoch; an interval of any length is accepted and an end before its start is not.
* `apps/web/src/pages/TasksPage.test.tsx` — the dialog lists what the file says
  (`结束时间` holds `2026-09-14T10:45`); saving a corrected end writes
  `CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 11:45] => 2:15` into the file; an end before its
  start shows the reason and leaves the file byte for byte as it was; deleting removes the `CLOCK:`
  line.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset): a task was
  clocked in and out from the list, its 「计时记录…」 dialog showed the interval with the two native
  controls, the end was moved 45 minutes later and saved — the dialog then read `0:45` and the row
  behind it followed. Screenshot of the dialog.
* `pnpm verify` — the whole gate.
