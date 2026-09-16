# ADR-0035: The Review Collects What Nothing Has Come Of

* **Status**: Accepted
* **Date**: 2026-09-14
* **Deciders**: OrgDown maintainers
* **Scope**: `apps/web` (`features/review`, `pages/ReviewPage`, `widgets/app-sidebar`, `app/AppRouter`), `features/promotion`, `F-CI-001` US4, `F-DP-004`

## Context

`ADR-0032` made promotion one act with three destinations, and left one thing
explicitly open: **where a user finds the records nothing has come of**. The
product model asks for it by name (§2.1: "这条还没被任何人用过"), and the research
is why it matters — captures rot when nothing ever comes of them (R10, R11), and
the answer this product chose is not "empty your inbox" (the timeline is a log,
`ADR-0025`) but making promotion cheap enough to happen.

The interface had every piece except the place: promotion existed on the
timeline, tasks existed on their own page, notes existed on theirs, and nothing
said *which records were still only records*.

## Decision

### 1. "Used" is derived, and it has exactly two shapes

A record has been used if:

* **something points at it** — a note that cites it, another entry that links to
  it, anything the backlink index can see (`F-OE-009`); or
* **it carries work** — a checkbox or a keyword task lives inside it, which is
  what "变成待办" writes (`ADR-0030`), and what the task list and "My Day" are
  built on.

Everything else is a record nothing has come of. Nothing about this is stored:
the review reads the same snapshot every other view reads, so a record that
leaves the list because it was promoted *is* promoted, not marked as such
(`ADR-0002`).

### 2. `/review` is the place, and it is reachable from the rail

The page shows the week (Monday-based, `ADR-0007`) — how much was written, how
much of it has somewhere to go — and then the records that do not, newest day
first, in the timeline's own reading order. Each row carries the time, the first
line, the way into the record itself, and **提升**: the same dialog the timeline
opens, backed by the same three writes (`features/promotion/model/promotion-writes.ts`),
because two copies of "write the task into the record" would be two answers to
one question.

The section says in words what it is counting (`UNUSED_EXPLANATION`): a list of
somebody's own thoughts with no reason beside it reads as an accusation rather
than as an invitation.

### 3. It is a surface, not a schedule

There is no reminder, no streak, no badge, and no "0 left" target: the review is
a place a person goes when they want to, and a product that nags about unread
thoughts has turned a log into a queue (`F-CI-001` AC2, the very thing the
timeline refuses to be). The weekly framing is there because a week is a unit a
person can hold, not because the page owes anybody a number.

### 4. It is where an agent will propose things

The product model's sixth decision is that an agent **proposes** and the user
decides — "these seven look like one thing, shall I make a note?". That proposal
needs a surface to arrive on, and this is it: the list of records nothing has
come of is exactly the material such a suggestion is about. Nothing proposes
anything today; the page is the place that makes the later step a small one.

## Consequences

* The other half of `ADR-0032` exists: promotion has both a way to act (the
  timeline's menu) and a way to find out what to act on (the review).
* A record disappears from the list the moment something comes of it, which is
  the only kind of progress this product can measure honestly from a text file.
* The page costs one scan of the workspace (`readEntries` + `tasks()` +
  `backlinkCounts()`), all of which the rail already reads; nothing new is
  indexed.
* Promotion's writes moved into the feature
  (`promotion-writes.ts`), so the timeline and the review cannot drift.

## Alternatives considered

* **A filter on the timeline** ("only unused"). Rejected: a review is a phrase a
  person says ("let me review the week"), and the timeline's job is to show
  everything in time order; a filter hides the context that makes a record worth
  reviewing.
* **Mark records as reviewed in a sidecar file.** Rejected: it is a second
  source of truth about the user's own material, and it would lie the moment
  somebody promoted a record from somewhere else (`ADR-0002`).
* **Reminders on a schedule.** Rejected: it turns a log into a queue, which is
  the one thing the inbox model refuses (`ADR-0025`).
* **Show only this week's unused records.** Rejected: an old thought is exactly
  the one worth seeing again, and hiding it would make the list a weekly chore
  rather than a review.

## Compliance

* `apps/web/src/features/review/model/review.ts` — `buildReview` (the two
  shapes of "used", the weekly counts), `groupByDay`, `UNUSED_EXPLANATION`.
* `apps/web/src/pages/ReviewPage.tsx` — the page, its rows and its dialog.
* `apps/web/src/features/promotion/model/promotion-writes.ts` — the three writes,
  shared with the timeline.
* `apps/web/src/widgets/app-sidebar/AppSidebar.tsx` and `app/AppRouter.tsx` —
  the rail's 「回顾」 row and `Mod+6`.
* `docs/product/zh-cn/features/F-CI-001.md`, `product-model.md` — the model this
  closes the loop on.
