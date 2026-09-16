# ADR-0181: The First Visit Is a State

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `F5`)
* **Scope**: `apps/web/src/dev/workspace-seed/dataset.ts` (`empty`),
  `apps/web/src/pages/{ReviewPage,TasksPage}.tsx`,
  `apps/web/src/features/review/model/review.ts` (`total`),
  `scripts/first-visit-probe.mjs` (new), `docs/guides/dev-datasets.md`,
  `package.json` (`dev:empty`); `ADR-0031` (the datasets), `ADR-0070` (the review)

## Context

Every dataset this repository can open is a workspace **somebody has written in**:
the demo is a week somebody had, the corpus is a parser's case list, and every
`/tmp` workspace a probe builds is written to before it is measured. The state a
new user actually meets — nothing at all — had never been looked at. The backlog
had it as a dev-quality item: *"`F5` 第二个数据集（`empty`）… 现在只能靠手工删工作区来试"*.

Measuring it needed no new dataset: run the probe host **without `--seed`** and
the app's own carrier is empty, which is exactly the first visit. Six routes,
measured that way, mostly said the right thing — the timeline says 「还没有记录。上面写一句，
回车即可。」, the notes page says 「还没有笔记。写个标题回车就能开始」, the calendar is
meaningful when empty, the insights page invites the first entry. Two pages did
not:

* **`/review`** showed *both* 「它们只是被记下来了——提升一条就是给它一个去处」 and
  「每一条记录都有了去处：要么被引用过，要么带着待办。」 — an explanation of a list that
  is empty, next to a sentence about "every record" when there are zero records.
  The two are written for different states and the page could not tell them apart.
* **`/tasks`** said 「今天还没有安排。从下面的建议里挑几条」 — and that sentence can *only*
  appear when the list is empty, because the suggestions are a section **of that
  same list**. It pointed at something that is never below it.

## Decision

### 1. The first visit is measured, and the measurement is kept

`scripts/first-visit-probe.mjs` runs against the app's own empty carrier and holds
three rules, one per route:

* **something to read** — a page that renders no words is not a state, it is a
  blank screen;
* **something to press** — a page with no control is a dead end;
* **nothing that is only true of a filled workspace** — the two sentences above
  are named, and the probe fails if they appear.

The third rule is the one that found the defects, and it is written as a list of
phrases rather than a general assertion because "this sentence is a lie here" is
not something a probe can derive.

### 2. `empty` is a dataset

`VITE_WORKSPACE_SEED=empty pnpm dev` (`pnpm dev:empty`) opens a workspace with
nothing in it — the marker file only, so the strip names the workspace and the
reset button has something to reset. It is for looking at by hand, which is what
`F5` asked for; the probe uses the *unseeded* carrier, because that is the true
first visit.

### 3. The review page says which of three states it is in

`buildReview` gains `total` — how many records the workspace holds at all — and
the page reads it:

* **nothing written yet**: 「还没有记录。去时间线写下第一条——之后这里会告诉你哪些还没被用起来。」
  (and no explanation of an empty list);
* **records exist and all have a home**: 「每一条记录都有了去处…」, the sentence it
  already had, which is true exactly here;
* **there are unused records**: the explanation and the list.

The model change is the point: **"nothing needs your attention" and "there is
nothing to review yet" are different facts**, and only the model could tell them
apart. The page had been trying to infer it from the length of a list.

### 4. The tasks page says something that is true wherever it is said

The 「我的一天」 empty state now depends on whether the workspace holds any open
work at all (`counts.all`):

* none: 「今天还没有安排，工作区里也还没有待办。在时间线或笔记里写 `- [ ] 待办内容`，或者在这里加一条。」
* some, none due: 「今天还没有安排，也没有到期的事。去「全部」里挑几件，或者写点新东西。」

Both name a place that exists. The five empty sentences now live in one function
that takes the count, rather than in a map that could not.

## Consequences

* **Measured on the empty carrier** (six routes): every page has words and at
  least one control, and `/review` reads 「还没有记录。去时间线写下第一条…」 (84
  characters, down from a contradictory 116).
* **Falsified both ways**: restoring the review page's old condition makes the
  probe fail with `/review：空工作区里说了「每一条记录都有了去处」`, and restoring the
  tasks sentence fails three unit tests.
* **The `F5` item is closed**: the first visit has a dataset to open, a probe to
  run, and three rules about what it must say.
* **Named, not hidden**: the probe does not visit the surfaces that need a
  workspace to exist (a note page, a workbench, a shared page — there is nothing
  to open); an empty *calendar* is still a calendar, so its rules are only "it has
  words and controls"; and the other pages' empty sentences are not pinned
  individually — the probe pins the two that were wrong, and a new page with a
  new sentence is caught only by the first two rules.

## Alternatives considered

* **One generic empty state, per page, always.** Rejected: a page that says
  "nothing here" without where to start is the dead end the second rule exists to
  catch.
* **Hide the review page until there is something to review.** Rejected: it is a
  destination in the rail, and a destination that disappears is worse than one
  that says what it is waiting for.
* **Infer "nothing at all" from `thisWeek === 0 && unused.length === 0`.**
  Rejected: that is also what a workspace with old, all-used records looks like,
  and those deserve the "everything has a home" sentence.
* **Add the dataset and stop there.** Rejected: a dataset nobody looks at is what
  the item already was.

## Compliance

* `node scripts/ui-probe.mjs scripts/first-visit-probe.mjs` — the six routes, the
  three rules, and the two phrases (**fails when either is restored**).
* `apps/web/src/pages/ReviewPage.test.tsx` — an empty workspace says there is
  nothing to review and not that every record has a home (**fails without the
  three-way state**).
* `apps/web/src/pages/TasksPage.test.tsx` — the two true sentences for
  「我的一天」, one per state (**both fail without them**).
* `apps/web/src/features/review/model/review.test.ts` — `total`, including the
  empty workspace.
* `pnpm dev:empty` — the state, by hand, as `F5` asked for.
* `pnpm verify` — the whole gate.
