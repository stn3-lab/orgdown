# ADR-0097: A Time Report Is Read Out of the Clock Lines

* **Status**: Accepted
* **Date**: 2026-09-15
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`src/org/clock-report.ts`); `apps/web`
  (`features/time-report/`, `pages/InsightsPage.tsx`); `F-TPM-007` (the report half),
  `F-IA-005` (where statistics live); `ADR-0028` (a clock is a `CLOCK:` line), `ADR-0002`
  (the file is the truth)

## Context

`F-TPM-007` has been half done since `ADR-0028`: time can be clocked in and out, the running
clock is visible in the sidebar, and every task row shows what has been recorded against it —
all read out of the `CLOCK:` lines in the files. What the feature document named as still
missing was the other half: **报表** — *where did the time go?*

That question has one honest source in this application, and it is not a new table: the
`CLOCK:` lines. A report is therefore a **reading** of the workspace, and the work is deciding
what each line belongs to — which is the question `ADR-0028` left to the task parser.

## Decision

### 1. Every clock belongs to the nearest task above it

`clockedTasks(content, range)` in `packages/orgdown-core/src/org/clock-report.ts` walks a file's
clocks and asks, for each one, **whose task it is**:

* the nearest task above the clock line owns it — a clock in a heading's drawer is that heading's,
  and one under a child heading is the child's, however deep the file goes;
* a clock on a **step** belongs to the task the step is part of (`F-TPM-001`: walk up
  `parentLineIndex`), so a checklist item that is a step of another is not a row of its own;
* a clock belonging to **no task at all** is not in the report. It is still in the file — this
  application did not write it, and a report is not the place to guess what it meant.

The first implementation asked a different question: "what did this task's own range add up to",
which is what `taskClockMinutes` answers for one task. A test caught what that costs — a heading's
range reaches down to the next heading, so a checkbox task under it was counted **twice**, once as
the heading's and once as its own. Attributing each *line* rather than summing each *range* is the
fix, and it is the rule a reader would state out loud.

### 2. A period counts a clock by where it started

`range.from`/`range.to` filter on `startedAt`. An interval that began before the period and ran
into it is one act; cutting it in half would invent minutes the file does not have. A **running**
clock counts up to `now`, so a task in progress is visible without the file being written.

### 3. The workspace report groups by what the task is called

`timeReport(material, { today, days })` in the web app reads every document's text — the same
material the revisit rules already load, so the page asks the workspace once — and adds the
minutes up **by task title**, across documents: the question is "how much time did 写周报 take",
and a task clocked in three entries is the same piece of work. A document counts once per task,
however many clocks it holds. It is a pure function of documents and a date, which is what makes
it testable without a workspace.

### 4. It lives on the insights page, and the bar is relative

The card is a section of `/insights`, not a page of its own: the user's own decision about
statistics was that they belong where the other numbers are (`F-IA-005`). The period is seven
days, said out loud in the card's own sentence, and each row's bar is drawn **relative to the
longest task in the list** — a report is read by comparing rows, not against a scale nobody can
see. A row opens a search for the task's own words, because the next question after "where did
the time go" is "show me that work", and the search already exists.

## Consequences

* The question `F-TPM-007` was waiting on — where the time went — is answered from the files, with
  nothing new to keep in step. Deleting this feature would leave a workspace whose clocks still
  read correctly in Emacs.
* The rule "a step's clock is its task's, a child heading's is its own" is now written twice
  (`taskClockRange` for one task, this module for a whole file) with a test on each side. That is
  deliberate — one answers a range question, the other an ownership question — and it is the kind
  of pair that drifts if nobody says they are supposed to agree.
* Still open, and named: **auto-tracking** (a watcher that writes clocks without being pressed),
  the UI for **correcting** a clock by hand (the core has `writeClockInterval`/`discardClock` and
  no page reaches them), per-day breakdowns, and a period the user picks rather than the fixed
  week.
* `pnpm verify` remains the gate.

## Alternatives considered

* **A separate time table.** The fastest thing to query and the first thing to be wrong: the files
  are the truth (`ADR-0002`), and a second store of time is a second thing to keep in step with
  edits, merges and deletions.
* **Sum each task's range** (`taskClockMinutes` per task). It is the function that already exists,
  and it double counts every checklist under a heading — the bug the tests caught.
* **Report per document instead of per task title.** Truer to where the clocks live, and useless
  for the question being asked: three entries with a clock on 写周报 are one piece of work.
* **Round to the nearest minute.** The task list already shows `0:00` for a clock shorter than a
  minute; a report that rounded differently from the row it came from would disagree with the
  screen the user just looked at.
* **Draw every task, including the ones with no time.** A list of zeroes is a list nobody reads,
  and the card has one sentence for the case where there is nothing.

## Compliance

* `packages/orgdown-core/src/org/clock-report.test.ts` — a heading task's own drawer is its time; a
  step's clock is in its task's total and is not a row of its own; a child heading stays a task of
  its own; a task nobody clocked is not in the report; a range counts by start (a clock that began
  before it and ran in is not counted, one that ran past its end is); a running clock counts to
  `now`; a document with no clocks is empty.
* `apps/web/src/features/time-report/model/time-report.test.ts` — the same task across two
  documents adds up and reports two documents; the list is longest first; what was clocked before
  the period is out; a document counts once per task however many clocks it holds; nothing clocked
  is an empty report; a running clock is visible with `now`.
* Measured in the running application (`docs/guides/ui-probes.md`, the `demo` dataset, a real
  press on a task's clock): the task list offered a clock on 11 rows; pressing it and pressing it
  again after a minute wrote the `CLOCK:` line, and `/insights` then showed 「时间花在哪 · 最近 7
  天一共记了 0:01，花在 1 件任务上。」 with that task as its only row. Screenshot of the card.
* `pnpm verify` — the whole gate.
