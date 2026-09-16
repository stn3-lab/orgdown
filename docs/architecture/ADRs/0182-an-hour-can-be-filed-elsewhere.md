# ADR-0182: An Hour Can Be Filed Elsewhere

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B3`, "把一条计时挪到别的任务")
* **Scope**: `apps/web/src/entities/journal-entry/api/journal-repository.ts`
  (`ClockRef`, `moveClock`, `writeAllWithHistory`, `relocateHeading`),
  `apps/web/src/features/time-tracking/{hooks/use-time-tracking.ts,components/ClockRecordsDialog.tsx}`,
  `apps/web/src/features/task-views/components/TaskPanel.tsx`,
  `apps/web/src/pages/TasksPage.tsx`, `scripts/clock-corrections-probe.mjs` (new);
  `ADR-0016` (one action, one undo step), `ADR-0028` (a clock is a line),
  `ADR-0147` (the corrections that were missing)

## Context

The mistake a clock makes is being started on the wrong thing: you open the timer
on 周回顾, work on 技术调研 for three quarters of an hour, and stop it. `ADR-0147`
gave the record dialog its two corrections — change the times, delete the line —
and the backlog kept the third one: *"把一条计时挪到别的任务"*.

Without it the fix is two gestures in two files: delete the line in the task you
did not work on, open the other task's record, and 「补一条」 with the times
retyped. The recorded hour is one fact, and it took two undos and a transcription
to move it.

The reason it was not simply another button is the shape of the writers. Every
correction so far is a single-document read-modify-write (`editDocument`), and the
undo history is **workspace-wide** (`ADR-0016`, `use-workspace-repositories`): the
journal repository is the only thing that can write two documents as one step
(it already does, for a tag rename across notes).

## Decision

### 1. One method, two documents, one step

`moveClock(from, to, clockLine)` on the journal repository:

* reads both documents through the same readers the rest of the file uses (an
  entry's content for a journal entry, a note's body for a note — `ADR-0028`'s
  coordinates);
* takes the interval out of the source with `discardClock` (which also removes a
  logbook the removal emptied) and writes the same interval under the target with
  `writeClockInterval`;
* **composes them in one file when both tasks are in one document**, so the file
  is never written half way through;
* records them with `writeAllWithHistory` — one `history.recordAll`, therefore one
  `Cmd+Z` puts the hour back where it was.

The interval's **times do not change**: this is not 「改时间」, it is where the
hour is filed.

### 2. What it checks instead of assuming

* **The source line must be a finished clock.** A running one has no end, and it
  is not a record to file elsewhere — that is what the stop button is for.
* **The target line must be a task, asked of the workspace's own reader.** The
  first version of this guard tested for a heading (`*+ `), and a test caught it
  immediately: half the journal's tasks are **checkbox lines** (`- [ ] …`), and
  the guard refused every one of them. It asks `extractTasks` now, which is the
  same reader the task list uses, so "is this a task" has one answer.
* **In one document, the target is found by what it says.** Removing the source
  line moves the target's line number (`discardClock` can take two lines above
  it), and a line number is not a name: the heading is looked up by ordinal, so
  the second 「* TODO 读资料」 stays the second one. An hour filed under a
  paragraph because a line moved is a write nobody could explain afterwards, so a
  target that cannot be found is a refusal, not a guess.

### 3. The interface asks, in the place the record is

Each interval in the record dialog (and in the task panel's copy of it) gains
**「挪到…」**, which opens an inline picker: the workspace's open tasks, without
the one the clock is on, filtered by a search field, eight shown at once. A row
offers no such action when there is nowhere to move to.

## Consequences

* **Measured on the running application** (`scripts/clock-corrections-probe.mjs`, the
  demo workspace): an hour recorded with 「补一条」 on 清空收件箱, moved to 挑一件下周要试的事
  — the source dialog then says 「这件任务还没有计时记录。」, the target has exactly
  **one** interval whose end is still the one it was recorded with. Run against a
  no-op move the probe fails (the source keeps its record), which is the shape of
  the defect.
* **Four repository tests** pin it, and the one that matters fails without the
  batch write: with two separate writes, one `Cmd+Z` restores one file and the
  hour disappears. The others cover the cross-kind move (note → journal entry),
  two tasks in one document, and the three refusals (a running clock, a target
  that is not a task, the same task).
* **A guard bug caught by its own test**: the heading-only check refused checkbox
  tasks. Recorded here because the next guard will face the same temptation —
  the pattern for "a task" is not a pattern, it is `extractTasks`.
* **Named, not hidden**: **splitting one interval into two** ("I worked on two
  things during one timer run") is still not done — it is the other half of the
  same backlog line, and it is a single-document edit like the ones that already
  exist; the picker lists **open** tasks only (filing an hour under something
  already done is a question about what "done" means, and nobody has asked it);
  the picker does not group by document; and `moveClock` trusts the *source* line
  beyond "is a finished clock" — a stale line number there is refused by
  `discardClock` only in the sense that it wrote nothing.

## Alternatives considered

* **Two writes through `editDocument`.** Rejected: two files, two undo steps —
  and the second half alone leaves a recorded hour belonging to nothing.
* **A batch primitive on `StoragePort`.** Rejected: the transform (an entry's
  content inside a bucket, a note's body inside its file) belongs to the
  repositories, and a port that wrote raw paths would have to know about notes.
* **Move by delete + 「补一条」, as the user does today.** Rejected: it makes the
  user retype the times, which is exactly the transcription the record dialog
  exists to remove.
* **A modal picker** (like the tag merge and append-to-note dialogs). Rejected
  here: the action belongs to one row of a short list, and a modal would hide the
  row whose interval is being moved.
* **Offer the action on every row and refuse at the end.** Rejected: a control
  that leads to a refusal is worse than no control, so the action appears only
  when the workspace has another task to file it under.

## Compliance

* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — the move
  between two notes (**fails when the write is not a batch**), between a note and
  a journal entry, inside one document, and the three refusals.
* `apps/web/src/pages/TasksPage.test.tsx` — the row's 「挪到…」, the picker, and the
  file that results: one `CLOCK:` line, now after the second task (**fails when
  the guard refuses checkbox tasks**).
* `node scripts/ui-probe.mjs scripts/clock-corrections-probe.mjs --seed demo` — the
  measurement in Consequences.
* `pnpm verify` — the whole gate.
