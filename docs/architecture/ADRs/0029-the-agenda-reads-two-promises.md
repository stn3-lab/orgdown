# ADR-0029: The Agenda Reads Two Promises, and Keeps What the Document Parked

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `packages/orgdown-core` (`org/keywords.ts`, `org/tasks.ts`), `apps/web` (`features/task-views`, `pages/TasksPage`), `F-TPM-001`

## Context

Two things were wrong with the task lists, and they were the same mistake seen
from two sides: the agenda was reading dates and states as if the file said less
than it does.

1. **One date, two meanings.** `SCHEDULED:` and `DEADLINE:` were collapsed into
   one "date": the deadline was preferred when both existed, and a *scheduled*
   day in the past was filed under 逾期. Org does not read them that way, and
   neither does anybody's day: `SCHEDULED:` is **when** the user means to start
   (the manual is explicit that it is not an appointment, R5), while
   `DEADLINE:` is a promise with a date on it. "I meant to start this Friday" is
   not a failure on Saturday — it is a task that is on the plate.
2. **Every later open keyword meant "in progress".** A document that declares
   `#+TODO: TODO DOING WAITING | DONE` says three things: what to do, what is
   being done, and what is **not a next action**. Our reader put `WAITING` in the
   board's 进行中 column and let it be suggested for today, which is the opposite
   of what the user wrote the word for. `F-TPM-001` already asked for this
   ("等待 / 挂起 … 需要'为什么停下'的状态"), and `ADR-0024` established that the
   document, not the application, names states.

## Decision

### 1. Only a deadline can be late

* A `DEADLINE:` before today is **逾期**, and says how many days.
* A `SCHEDULED:` day that has come round puts the task on the plate **today**;
  it is never called late, and it never wears a warning tone.
* A task with both surfaces on the **earlier** of its two dates — planned Friday,
  due Monday, appears Friday — and the row leads with the promise (「截止 9月21日」)
  and mentions the plan quietly beside it (「计划 9月18日」).
* A task with neither date is 没有日期, and is not counted as late or due.

### 2. The open keywords are a ladder, and the top rungs are parked

`#+TODO:` lists open states **in order**, and the order is the meaning Org gives
it: the first word is what a task starts as, the second is what it becomes when
somebody starts working on it, and any word after that is a state the document
invented for work that is **not a next action** — `WAITING`, `SOMEDAY`, a word of
the user's own. `parkedKeywords` returns those, and `OrgTask.parked` carries the
answer to the views.

That reading is literal, and the literal reading is worth stating: a document
that writes `#+TODO: TODO WAITING | DONE` has said that **its** in-progress state
is called WAITING, and we take it at its word. We can read where a document put a
keyword; we cannot know what a word means. So the interface shows the document's
own word wherever it shows a state, and a user who meant "waiting" can see the
problem and move the word.

### 3. Parked work is kept, out of the plan

A parked task:

* is **not** suggested for My Day, and is not part of any date bucket;
* is **not** hidden either: the plan list ends with a 「等待 / 搁置」 section
  holding them, each row wearing the document's word;
* still appears in 全部 and 重要 like any other open task, and in the count beside
  its list, because the rail's number has to agree with what the page shows.

"Waiting on Sam" is the answer to why work is not moving, and a list that dropped
it would make the user keep that fact in their head instead.

## Consequences

* The plan list answers "what do I owe, and when" with two different kinds of
  answer, which is what makes it usable for review as well as for scheduling.
* A task can be off the day's plate **without being deleted, rescheduled or
  hidden**: the file says `WAITING`, and the agenda believes it.
* Nothing new is stored. Both facts are read out of the keyword set and the
  planning line, so Emacs sees exactly the same file (`ADR-0002`).
* A document that declares only two open words has no parked state, and nothing
  changes for it. That is the common case, including every file OrgDown writes.
* `WAITING` written as the *second* open word is read as in-progress. It is
  visible as such on the row (the word is shown), and the fix is one word in the
  document's own declaration line.

## Alternatives considered

* **A list of well-known parked words** (`WAITING`, `SOMEDAY`, `HOLD`).
  Rejected: the vocabulary belongs to the document, and a hard-coded list would
  misread a document that uses those words for its own states.
* **Park only when the task has no date** (a "someday" reading). Rejected: it
  makes the state depend on the dates rather than on the word, so a waiting task
  with a deadline would come back onto the plate — the exact case the user wants
  quiet.
* **A fifth smart list for waiting.** Rejected for now: the four lists are the
  rail's rows and the maintainer's model is Microsoft To Do's; a section inside
  the plan keeps the destination count the same while the backlog
  (`F-TPM-001` PFE2 "等待中的任务视图") stays open.
* **Drop the scheduled date from the row entirely** and show only deadlines.
  Rejected: the plan is what the user wrote down to do, and hiding it makes the
  agenda answer half the question.

## Compliance

* `packages/orgdown-core` — `parkedKeywords`, `isParkedKeyword`, `OrgTask.parked`.
* `apps/web` — `features/task-views/model/task-due.ts` (the two promises),
  `model/task-lists.ts` (the parked section), `pages/TasksPage.tsx` and
  `components/TaskBoard.tsx` (the row and card wording).
* `docs/product/zh-cn/features/F-TPM-001.md` — the lists this record changes.
* `ADR-0024` — unchanged: states are still declared keywords. This record only
  says what the *order* of an open-keyword declaration means.
