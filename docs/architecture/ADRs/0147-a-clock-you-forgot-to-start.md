# ADR-0147: A Clock You Forgot to Start Can Be Written Afterwards

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B3`, the "record one afterwards" half)
* **Scope**: `apps/web` (`features/time-tracking/model/clock-input.ts`,
  `features/time-tracking/hooks/use-time-tracking.ts`,
  `features/time-tracking/components/ClockRecordsDialog.tsx`,
  `features/task-views/components/TaskPanel.tsx`, `pages/TasksPage.tsx`); `F-TPM-007`;
  `ADR-0028` (a clock is a line, and only one runs at a time), `ADR-0098` (the record of one task's
  clocks, corrected in place), `ADR-0124` (the task panel), `ADR-0125` (the same rule in both
  surfaces)

## Context

`ADR-0098` gave the record a way in: a task's `CLOCK:` lines listed with their two ends in the
platform's own date-time control, editable and deletable, all through the writers core has had
since `ADR-0028`. That closed *correction* and left the other half of real life open:

**the clock you forgot to start.** You work on something for ninety minutes, realise the timer is
not running, and the app offers to start it **now** — which records the wrong ninety minutes and
loses the right ones. The writer for this has existed the whole time: `writeClockInterval` takes a
`null` clock line and *adds* an interval instead of correcting one (`org/clock.ts`, tested since
`ADR-0028`). Nothing in the interface ever passed that `null`, so the only way to record a past
stretch was to open the file in Emacs — the same gap `ADR-0098` closed for the other direction.

## Decision

### 1. The record grows an "补一条"

`ClockRecords` — the list inside the dialog the row's `⋯` opens **and** inside the task panel
(`ADR-0124`) — gains one control under the intervals. Pressing it opens two date-time fields and
保存/取消; saving goes through `useTimeTracking.add`, which is the same `editDocument` walk the
corrections use, ending in `writeClockInterval(text, taskLine, null, start, end)`.

One rule, two surfaces (`ADR-0125`'s own test): the dialog and the panel render the same component
and therefore the same form.

### 2. The form opens on a guess, and the guess follows the file

A form that opened on two empty fields would make somebody work out both ends from nothing. So
`newIntervalDraft({ intervals, runningSince, now })` fills them:

* **the start is where the last recorded interval ended** — work on a task continues where it
  stopped — or an hour before the end when the task has no record yet;
* **the end is now**, or **the start of a clock that is still running on this task**: that clock
  already covers the time from its start onwards, and an interval reaching over it would be counted
  twice in every total below it (`ADR-0028`'s "one clock at a time", read from the other end);
* a running clock on **another** task changes nothing: it says nothing about when this one was
  worked on;
* both ends are rounded to the minute the input reads, and a guess whose end would land before its
  start falls back to the hour — a form that opens on a value it would refuse to save is worse than
  no guess.

Everything is editable, which is what makes guessing allowed at all.

### 3. The same validation as a correction, and no more

Two times must be filled and the end may not be before the start; anything else is written. What is
**not** checked: an interval that overlaps one already recorded. The file may legitimately hold two
lines for one stretch (two people's times, a clock left running while somebody did something else),
and refusing would be this application inventing a rule Org does not have. The overlap with a
*running* clock of the same task is the one case the **guess** avoids, above.

### 4. The buttons in the list are named by their place

Adding a third 保存 to the same dialog made every row's buttons ambiguous — five intervals would
hold five buttons called 保存 and five called 删除, which tells neither a reader nor a screen reader
which row they act on (the defect the plugin settings' "删掉 … 的第 N 项" was fixed for). The row
buttons are therefore `保存第 N 条` / `删除第 N 条`, and the new one is `保存补记的那一条`.

## Consequences

* **Measured on the running application** (the demo dataset, the first task in 全部):
  * the menu's 计时记录… opens the dialog, and 补一条 opens a form whose guess —
    `2026-09-16T13:31 → 2026-09-16T14:31` — is the hour before now, because that task has no record
    yet;
  * saving `08:00–09:30` writes a real line and the dialog lists it: `1:30 开始 结束 保存 删除`;
    closing the dialog leaves the row reading `1:30` — the total the report will use;
  * with a clock **started on that task first** (the row's clock button, `开始计时：…`), the open
    clock appears in the list as `0:00 还在计时` and the form's guess becomes
    `13:31 → 14:31`, i.e. its end is that clock's start: the remembered interval stops exactly where
    the running one begins.
* **The two halves of a record now have the same shape**: correct a line, delete a line, or write
  the one you forgot — all three go through the same writers, the same file, and the same single
  undo step per write.
* **Named, not hidden**: no "start the clock at this time instead" (that is a different act — it
  would have to stop whatever runs now — and the form covers the need); no overlap check (§3); no
  rounding of the written interval beyond the minute the control offers; and the report still adds
  up whatever the file says, which is why the corrections exist at all.

## Alternatives considered

* **A separate "加一条计时" dialog** beside the record. Rejected: the record is where a task's times
  are read, and a second dialog would be a second place to learn — the same reasoning `ADR-0098`
  used to put the two corrections *into* the record.
* **Empty fields, no guess.** Rejected: the guess is the difference between one edit and working
  out four numbers; every field it fills is editable, and it is derived from the file's own last
  line rather than from anything the application believes about the user's day.
* **Refusing an interval that overlaps an existing one.** Rejected for this slice: it is a real
  possibility in a plain-text file (`ADR-0002` — the file may say something the application would
  not have written), and the totals would then silently disagree with the lines. Named in §3.
* **Defaulting the end to now even when a clock runs on the task.** Rejected: it would invite a
  double-counted stretch, and the running clock's start is exactly where the missing interval must
  stop.
* **Keeping the third 保存 in the same dialog unnamed.** Rejected by the repository's own rule about
  names: two controls with one name is a defect, not a convenience.

## Compliance

* `apps/web/src/features/time-tracking/model/clock-input.test.ts` — the guess from the last end, the
  hour when there is nothing, the stop at a running clock, the fallback when the data would make a
  negative interval, and the minute rounding.
* `apps/web/src/pages/TasksPage.test.tsx` — the dialog adds an interval the user remembered (the
  file gains the line, the one beside it is untouched, and the list re-reads it), and refuses one
  whose end is before its start without writing anything.
* Existing tests for correction and deletion were updated to the named buttons (`保存第 N 条` /
  `删除第 N 条`) — a change that makes them assert *which* row they act on.
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/clock-add.png`, `/tmp/clock-add-running.png`).
* `pnpm verify` — the whole gate.
