# ADR-0041: Finishing a Task Writes the Moment

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/tasks.ts`, the new
  `org/planning-line.ts`), the task views; `F-TPM-001` AC4, `ADR-0002`,
  `ADR-0014`, `ADR-0024`, `ADR-0029`

## Context

Org writes a completion into the file:

```org
* DONE Write the report
  SCHEDULED: <2026-09-18 Fri> CLOSED: [2026-09-21 Mon 18:04]
```

`F-TPM-001` AC4 asks for that timestamp, and the record that settled task states
(`ADR-0024`) left it out on purpose, with the reason written down: adding a
timestamp is a second line changing, and that decision was about the state itself.
The result was a gap that showed in two places at once — a file OrgDown wrote
never said when anything finished, and a file Emacs wrote said it in a line
OrgDown preserved but never read.

## Decision

### 1. Finishing stamps the moment; re-opening takes it away

`setTaskState` and `toggleTaskKeyword` write `CLOSED: [YYYY-MM-DD Day HH:MM]` on
the planning line under the heading when the task becomes done, and remove the
entry when it stops being done. The line is edited, not rebuilt
(`setPlanningValue`): the dates, their repeaters and the user's spacing come back
untouched, and a line whose last entry just left is removed rather than left
empty.

### 2. Only a real change stamps anything

Asking for the state a task already has changes nothing and stamps nothing. A
second `CLOSED:` time would be this product inventing a fact about somebody's
day, and "I clicked done again" is not a new event.

### 3. A checkbox is a step, not a headline

Ticking a box writes one character and nothing else. Org stamps headlines only,
and a checkbox's dates are *inherited* from the heading above it (`ADR-0029`) —
stamping `CLOSED:` on that heading because a step inside it was ticked would be a
claim about the whole block that nobody made.

### 4. A task that repeats is rescheduled, not closed

The completion path already sends a repeating task to `rescheduleTask`
(`ADR-0014`), which moves the date and leaves it open. It therefore never reaches
the stamp: a weekly review that happened is not finished, it is next week's.

### 5. The planning line has one vocabulary, in a module of its own

Two writers now edit the same line — the date picker (`planning.ts`, which knows
which heading a task belongs to) and the state change (`tasks.ts`, which knows
what being finished means) — and the second one could not import the first,
because `planning.ts` already imports `tasks.ts` for the tasks it edits.

So the *line* moved down: `org/planning-line.ts` holds the entry keywords, the
date formatter and the one function that replaces, adds or removes an entry.
`planning.ts` keeps the document-level work and re-exports what callers have
always reached for; `tasks.ts` imports the line. The alternative was a cycle or a
second implementation of the same line edit, and both are worse than a file that
exists to have one answer.

## Consequences

* A file OrgDown writes reads in Emacs the way an Emacs-written file reads: the
  completion is there, and the agenda can answer "when did I finish this".
* `OrgTask.closed` is read rather than assumed, so a file Emacs stamped shows the
  same fact here — and a day-only `CLOSED:` (what an older file has) reads as a
  day with no time rather than as midnight.
* Completing a task now writes two lines instead of one, which is one more edit
  per completion in the undo history; the history already treats a gesture as a
  group (`ADR-0016`), so undo takes both back together.
* A task list that shows "finished on" is now possible without re-parsing the
  file — the field is on the task — and is deliberately **not** built yet: the
  promise AC4 makes is about the file, and a column nobody asked for is a column
  that will be wrong about something else.
* The extraction is invisible to callers: `formatPlanningStamp` and
  `PlanningKind` still come out of `planning.ts`.

## Alternatives considered

* **Stamp on every `setTaskState` call, changed or not.** Rejected: it makes a
  repeated click rewrite history, and the second time is always wrong.
* **Stamp checkboxes too.** Rejected: it writes into a heading somebody else's
  step belongs to, and Org does not do it.
* **Let the caller stamp, after the state change.** Rejected: the rule would live
  in four call sites (the task page, both repositories, the board), and the fifth
  one would forget.
* **Import `planning.ts` from `tasks.ts` and accept the cycle.** Rejected: a
  module graph with a loop in it is a question every future reader has to answer
  again, and the extraction answers it once.
* **Keep `CLOSED:` unread, so only writing changed.** Rejected: half a feature —
  the same file would say when something finished and the interface would not
  know.

## Compliance

* `packages/orgdown-core/src/org/planning-line.ts` — the line: `PlanningKind`,
  `formatPlanningStamp`, `IS_PLANNING_LINE`, `setPlanningValue`.
* `packages/orgdown-core/src/org/tasks.ts` — `withClosedStamp`, the two writers
  that use it, and `TaskClosed` on `OrgTask`.
* `packages/orgdown-core/src/org/planning.ts` — the document-level date editing,
  now built on the shared line.
