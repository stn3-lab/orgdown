# ADR-0189: A Subtree Has Its Own Total

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B3`, the last item of the
  time line: `CLOCKSUM`)
* **Scope**: `packages/orgdown-core/src/org/clock.ts` (`subtreeClockMinutes`),
  `apps/web/src/entities/journal-entry/api/journal-repository.ts`
  (`clockSubtreeTotals`), `features/time-tracking/hooks/use-time-tracking.ts`,
  `features/time-tracking/components/ClockButton.tsx`,
  `features/task-views/components/{TaskBoard,TaskPanel}.tsx`,
  `pages/TasksPage.tsx`, `scripts/clock-subtree-probe.mjs` (new);
  `ADR-0028` (a duration is derived from the two stamps), `ADR-0182`/`ADR-0183`/
  `ADR-0184` (the other three readings of the same lines)

## Context

The time records have four readings now: what one task took (`taskClockMinutes`),
what a month holds (`clockRecords`), where it went by tag (`ADR-0184`), and the
corrections that fix a wrong line (`ADR-0182`, `ADR-0183`). `B3` named the one
still missing — Org calls it `CLOCKSUM` — and the module that owns the rule said
so in its own words:

> *"Org's subtree sum is a third number, and a caller that wants it can add the
> children up itself."*

Nobody was that caller, and the gap is visible on the screen where time is read.
A **child headline is a task of its own** (`tasks.ts`: "a headline cannot be a
step"), so a project written as

```org
* TODO 调研报告
  :LOGBOOK:
  CLOCK: … => 0:30
  :END:
** TODO 读三篇论文
   :LOGBOOK:
   CLOCK: … => 1:00
   :END:
```

shows **`0:30`** on the parent's row. The number is correct and it answers the
wrong question: somebody asking "how long did this take" reads half an hour for
an hour and a half of work, and nothing on the screen says which of the two they
are looking at.

## Decision

### 1. `subtreeClockMinutes` — one function, Org's rule

`org/clock.ts` gains a pure function over a document's text: for **every
headline** it returns the minutes recorded in that headline's whole subtree.

* **A step is its task's time.** Checkbox lines live inside their headline's
  range, so they are already counted and are never added twice — the rule
  `clockedTasks` and `taskClockRange` already keep (a first version of the
  report counted a task's steps twice, and a test caught it).
* **A child headline is summed into its parent and stays its own number.** Both
  readings exist, and neither replaces the other.
* **A child headline needs no keyword.** A subtree is a tree: an untitled
  `** 写提纲` with a logbook counts towards `* TODO 调研报告`, exactly as Org
  sums it. The *list* still shows only declared tasks.
* **A run that has not ended counts to `now`**, like every reading of a running
  clock (`ADR-0028`).
* **A subtree is one document.** A heading in another file is not a child; two
  files that talk about the same project are two trees.

The range a headline owns is computed from the parse the function already has
rather than by calling `taskClockRange` once per headline — the same range, from
the same rule, and a test pins the two together.

### 2. `clockSubtreeTotals` — the workspace reading

The repository answers with the same key shape as `clockTotals`
(`taskClockKey(kind, id, line)`), narrowed to **headline tasks**, so the two maps
are comparable and every entry is `>=` its counterpart. A checkbox task has no
children, so it is absent rather than equal — "nothing more to say" is a state
the interface can act on.

### 3. Both numbers on the row, both numbers in the panel

The tasks list and the board card show the row's own time (unchanged, right
beside the clock control that produces it) and, **only when it is smaller**, a
muted 「（含子任务 1:30）」 whose title spells both out. The task panel — where a
reader goes to see what a task is made of — writes them in full: `已计 0:30` and
`含子任务共 1:30`.

Showing only the subtree would make the clock control's own number unreadable
(press stop and the number moves by minutes that are not the row's); showing only
the row's own is the defect this record is about. The pair is the answer, and the
word 「含子任务」 is what makes the second number mean something.

## Consequences

* **Measured on the packaged application** (`scripts/clock-subtree-probe.mjs`, a
  workspace built by the probe): the parent's row reads
  `调研报告 0:30 （含子任务 1:30）`, the child's reads `读三篇论文 1:00` with no
  second number, and the panel shows `已计 0:30` / `含子任务共 1:30` with the
  interval's own control still starting at `2026-09-07T09:00`.
* **Falsified the other way**: with the roll-up removed (a headline no longer
  adds its children), three core tests, one repository test and the page test
  fail — the numbers collapse to the row's own time, which is the state this
  record was written about.
* **`B3` is done.** The time line's five readings (a task, a range, a tag
  breakdown, the corrections, the subtree) all exist; what is left of the
  register's time items is the calendar view (`F-OI-006`) and the deliberate
  refusal to reject overlapping intervals (`ADR-0147` §3).
* **Named, not hidden**: the subtree sum is **not** written to any file — Org's
  column view is a view, and this is a derived number like every other one here
  (`ADR-0002`); a project whose parts live in *different* files still shows one
  number per file, because a cross-document sum would need a group the workspace
  does not have (the same gap `C8` names for books by folder); the number counts
  clock lines only, so a task worked on without a clock is invisible here as it
  is everywhere else; and the note page's outline does not show times — the
  tasks list is where time is read, and adding a column to every outline is a
  different decision about a different surface.

## Alternatives considered

* **Show the subtree as the row's only number.** Rejected: the control beside it
  starts and stops *this* task's clock, and a number that moves by somebody
  else's minutes when you press it is worse than a small one.
* **Fold the subtree into `clockTotals`.** Rejected: the two numbers answer two
  questions, and every existing caller (the board, the panel, the running-clock
  indicator) wants the row's own. Changing them all to make one page right would
  be a silent change of meaning in five places.
* **Compute it in the page from the document text.** Rejected: the page holds no
  document — the repository's snapshot does, and one derivation is what keeps
  the two numbers on a row about the same text.
* **Sum across documents by task name** (the insights report's rule). Rejected
  here: that report is about *a name across the workspace* and says so; a
  subtree is a shape inside one file, and mixing the two rules would make the
  parent's number depend on an unrelated note.

## Compliance

* `packages/orgdown-core/src/org/clock.test.ts` — descendants, a depth-3 tree, a
  sibling that ends the subtree, a headline with nothing recorded, a running
  clock, and agreement with `taskClockMinutes`
  (**the first three fail without the roll-up**).
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — the
  workspace map, an untitled child counting towards its parent, and two files
  staying two trees (**the first fails without the roll-up**).
* `apps/web/src/pages/TasksPage.clocks.test.tsx` — the row shows both numbers
  and a leaf shows one; a note task's panel still reads the file
  (**the first fails without the roll-up**).
* `node scripts/clock-subtree-probe.mjs` — the measurement in Consequences.
* `pnpm verify` — the whole gate, which packages and checks the application
  (`ADR-0187`).
