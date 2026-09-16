# ADR-0032: Promotion Is One Act, With Three Destinations

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/promotion`, `pages/JournalPage`, `widgets/journal-stream`), `F-CI-001` US4, `F-TPM-001`, `F-IA-007`

## Context

The product model says the way out of the timeline is **promotion**: a record
becomes something you work on, and the record itself stays where it was written
(§2.1, and `F-CI-001` US4). That is the answer to the one objection the research
kept raising — captures rot if nothing ever comes of them (R10, R11) — without
turning the timeline into a queue that has to be emptied.

What the interface had, before this record:

* 「转为笔记」 in an entry's menu — made a note, with a `来源：` reference;
* 「整理成笔记」 in the selection bar — the AI-assisted version of the same idea;
* **nothing at all** for "make this a task", even though a checkbox task is the
  most common thing a captured thought turns out to be;
* 「复制引用」 and 「被引用 N」, which are the link half of the same story.

So the same act wore three names, one destination was missing, and the concept
the product model is built on — 提升 — appeared nowhere on screen.

## Decision

### 1. One word, one place, three destinations

A record's menu carries a single row, 「提升…」, and the dialog behind it offers
the three places a record can go:

| Destination | What it does |
| :--- | :--- |
| 变成待办 | Appends `- [ ] …` to the record it came from |
| 加进今天 | The same task, and puts it on today's list |
| 整理成笔记 | Creates a note whose body names the record it came from |

The dialog is where the concept is explained once — including the sentence that
makes promotion safe to do while thinking: **提升不改动你写下的字**. The
destinations are rows with hints rather than verbs scattered around the card,
because the point is that the user learns one thing, not three.

### 2. A promoted task joins the record; it is not copied elsewhere

`- [ ] …` is appended to the end of the entry's own content. Three consequences
follow, and all three are the reason for the choice:

* the task **inherits the record's dates** — the entry is the block
  (`ADR-0030`), so a record captured in a block that says "due Friday" produces a
  task that says the same thing;
* the task list's 「打开源文件」 leads to the thought itself, not to a copy of it;
* promoting does not manufacture a second record in the timeline, which is what a
  "create a task somewhere else" write would do.

Asking twice is one request: if the record already carries a checkbox with those
words, nothing is written and the interface says so.

### 3. A selection promotes the selection

If the user has text selected **inside the record's card**, that text is what the
promotion is about (`F-CI-001` AC3): it becomes the task's words, or the note's
title and body. A selection elsewhere on the page is not carried in — it belongs
to whatever it is on.

### 4. The three destinations keep their own honesty

* A task is written where tasks live, in Org's own syntax, and is undoable like
  any other edit (`F-OE-016`).
* "Today" reuses the same list the task page's ☀ button writes, keyed by the
  task's source and line (`F-TPM-001`), so the two ways in cannot disagree.
* A note starts as one of our outputs, with the `来源：` reference the sources
  panel already reads (`ADR-0027`) — written by the program, never by a model.

## Consequences

* The concept in the product model exists on screen: one row, one word, and a
  dialog that says what it does.
* 「加进今天」 is expressible from the timeline at last, which previously required
  finding the task on another page.
* The multi-select path keeps its own name (「整理成笔记」) because it is a
  different act over several records — an output assembled from a set, not one
  record sent somewhere — and the AI-assisted version is offered there.
* **Still to come** from the same part of the model: the review entry for records
  that have never been used ("还没被任何人用过", §2.1), and AI *proposing* a
  promotion during a review ("这七条像同一件事", decision 6 of the model). This
  record deliberately fixes the words and the writes first, because a suggestion
  is only useful once the thing it suggests is one thing.

## Alternatives considered

* **Three menu rows (变成待办 / 加进今天 / 整理成笔记) with no dialog.** Rejected:
  a menu can carry verbs, not explanations, and the one fact that must be said —
  the record is not consumed — has nowhere to go.
* **Promote a task into today's bucket instead of into the record.** Rejected: it
  would duplicate the words in the timeline and lose the record's dates, which is
  the opposite of what a capture is for.
* **Keep 「转为笔记」 as a shortcut beside 「提升…」.** Rejected: two words for one
  destination is the problem this record exists to fix; the dialog costs one
  click and teaches the concept.
* **Promote without touching the record at all** (a separate task file or a
  database row). Rejected by `ADR-0002`: a task is a line in the user's text, and
  the timeline is where the text is.

## Compliance

* `apps/web/src/features/promotion` — `model/promotion.ts` (`promotionTitle`,
  `hasTask`, `promoteToTask`), `components/PromoteDialog.tsx`.
* `apps/web/src/widgets/journal-stream/JournalBlock.tsx` — the 「提升…」 row and
  the selection it hands over.
* `apps/web/src/pages/JournalPage.tsx` — the three writes and my-day.
* `docs/product/zh-cn/features/F-CI-001.md` — US4's acceptance criteria.
* `docs/product/zh-cn/product-model.md` — §2.1, §5 (the promotion row).
