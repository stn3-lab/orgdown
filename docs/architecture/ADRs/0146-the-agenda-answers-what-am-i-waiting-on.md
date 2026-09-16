# ADR-0146: The Agenda Answers "What Am I Waiting On"

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B1`, the waiting half)
* **Scope**: `apps/web` (`features/task-views/model/task-lists.ts`,
  `features/task-views/components/task-view-icons.ts`, `pages/TasksPage.tsx`);
  `packages/orgdown-fixtures/workspaces/demo/notes/技术调研.org`; `F-TPM-001`;
  `ADR-0024` (a task's state is a keyword the document declared), `ADR-0029` (the agenda reads two
  promises, and keeps what the document parked), `ADR-0009`/`ADR-0028` (the smart lists beside the
  calendar)

## Context

The product model says a day asks three questions — **今天 · 接下来 · 等待** — and the app answered
two and a half of them. My Day and Planned answered "today" and "when"; the parked state (`WAIT`,
`WAITING`, `SOMEDAY`, whatever the document declared after its second open keyword) was read
correctly, kept out of the day's suggestions, and shown as a **section at the bottom of Planned**.

That is the half-answer. "What am I waiting on" is a question about *what is not moving* — the work
that is neither done nor something to pick up — and the only place to read it was under a week of
dated work, in a list called 计划. The register wrote the done-condition plainly: *"一件'等别人'的
事不会天天出现在'今天'，但它仍在库里、仍能一键回到源文件"*. The first and third parts were true;
"仍在库里" was true only if you scrolled.

## Decision

### 1. A fifth smart list: 等待 / 搁置

`TASK_VIEWS` gains `{ value: 'waiting', label: '等待 / 搁置', description: '等别人或等条件的，不算今天的活' }`,
placed **after 计划** — the three questions read in the order a day asks them, and the waiting list is
the same axis as the plan ("when, and whether it moves at all") seen from the other side.

The label is the section's own name (`PARKED_SECTION_TITLE`), not a second word for the same thing:
`WAIT` is the *document's* word and stays on the row as it always has.

### 2. It is the same section, by itself

`waitingSection(items)` is `parkedSection(items)` without a heading, and both are `isParked` +
`sortByDue` — one rule about what counts as parked (`task.parked`, read by core from the document's
declared keywords), so the plan's corner and this list can never disagree, and the order a waiting
task appears in is the same in both places.

**The plan keeps its corner.** Two lists may hold the same task (they already do: 重要 ⊂ 全部), and
the corner is where somebody reading a plan meets a thing that will not happen this week. What
changed is that it is no longer the *only* place.

**No heading inside the list.** A section titled after the page would say the same two words sixty
pixels apart; the page's own heading is the name, and the rule behind the list lives in its empty
state — which is where somebody who sees no tasks is the person who needs it.

### 3. There is nowhere to type in it

The inline composer is hidden on this list. Adding a task writes a checkbox line
(`- [ ] …`), and **a checkbox can never be parked** — it has no keyword to carry the state
(`ADR-0024`). A composer here would produce a task that does not appear in the list it was typed
in, which is the shape this interface refuses everywhere else ("a control that cannot do what it
says is worse than one that is not there", `VoiceNoteButton`).

The empty state therefore teaches the rule instead of apologising:
`没有等待中的事。文档里在「进行中」之后多声明一个关键词（笔记页的「关键词」，例如 #+TODO: TODO DOING WAIT | DONE），标题任务标上它就收在这里。`

### 4. The demo workspace waits on something

`packages/orgdown-fixtures/workspaces/demo/notes/技术调研.org` gains
`#+TODO: TODO DOING WAIT | DONE` and one parked headline
(`* WAIT 等同事确认"试一周"到底从哪天算起`, due 2026-09-25). A demo that never exercises the
surfaces the application has is a demo that hides them: the waiting list, the board's keyword
vocabulary and the review's "parked" corner all need one document that declares a third state.

## Consequences

* **Measured on the running application** (`demo` dataset, after the fixture above):
  * the rail carries **five** lists with their counts —
    `我的一天 0 · 计划 2 · 等待 / 搁置 1 · 重要 0 · 全部 14` — and the row for the list is
    `aria-current="page"` when it is open;
  * `/tasks?list=waiting` draws one row,
    `等同事确认"试一周"到底从哪天算起 · WAIT · 截止 9月25日 · 还有 9 天`, with the document's own
    word on it and the row's menu (`打开源文件`, `日期…`, `计时记录…`) unchanged — the third part of
    the register's done-condition;
  * the composer is **absent** on that list (`添加待办` count 0) and present on the others;
  * **计划** still ends with `等待 / 搁置` before `已完成 · 6 条`, and **我的一天** is empty — the
    parked task is not today's work anywhere.
* **The agenda now answers three questions** with four lists that do not repeat each other's rules:
  today (chosen + suggested), when (dated, bucketed), what is not moving (parked), and the two
  cross-cutting ones the app already had (important, all).
* **Named, not hidden**: no "waiting on **whom**" field. The reason a task is waiting belongs in
  the document — prose under the headline, or a `:WAITING_ON: 张三` property, which the existing
  `prop:` search already finds — and lifting it into the row would be a claim about somebody's file
  this application has not been asked to make. Also not here: a one-tap way to **park** a headline
  from the app (the board's three columns are the shapes `TaskState` has; the document's third
  keyword is written in the editor, where keywords live), a count of how long something has been
  waiting, and any nagging.

## Alternatives considered

* **A filter on Planned ("只看等待")** instead of a list. Rejected: the smart lists are places with
  addresses, counts and rail rows — that is what makes "where do I look for this" answerable — and a
  filter would leave the question as something to construct.
* **Keep the parked corner as the only place** and let the register's "still findable" mean
  "scrollable". Rejected: it is exactly the reading the user's complaint about lists was about
  (`ADR-0144`): a thing that exists but cannot be recognised at a glance.
* **Rename the view 等待 only** (dropping 搁置). Rejected: the corner has been called 等待 / 搁置
  since `ADR-0029`, the two words are what the state means (waiting on somebody, or parked by the
  user), and a list that renamed the section it now *is* would be a second name for one thing.
* **Add a fourth board column for parked work.** Rejected for this slice: `TaskState` is a union of
  the three shapes a task has (`open`/`doing`/`done`), the board's columns are those shapes, and
  parked-ness is a property of the **keyword the document declared** rather than a fourth shape —
  a parked card sits in 待办 today and dragging it out is a real edit. Turning parked-ness into a
  fourth state is a model change with its own consequences (checkbox spellings, `CLOSED:` stamps,
  every board test) and it is not what the missing question needed.
* **Show the list without a demo that uses it.** Rejected: the fixture is the only workspace a new
  user sees, and a feature it never exercises is a feature they never meet.

## Compliance

* `apps/web/src/features/task-views/model/task-lists.test.ts` — the waiting list holds exactly the
  parked tasks, in due order, under no heading, and says nothing when none are parked; the counts
  for every list, including the new one.
* `apps/web/src/pages/TasksPage.test.tsx` — the page opens on `?list=waiting`, draws one heading and
  not two, shows the parked headline the plan also holds, leaves the dated task out, and offers no
  composer; the rail row is a real link with the count.
* `apps/web/src/dev/workspace-seed/dataset.test.ts` — the demo dataset still reads as a workspace
  with the new declaration and headline in it (the fixture tests are structural on purpose).
* Measured on the running application: the observations in Consequences, screenshotted
  (`/tmp/waiting-list.png`).
* `pnpm verify` — the whole gate.
