# ADR-0264: The Record Is the Home, and Review Is One Surface

* **Status**: Accepted
* **Date**: 2026-10-26
* **Deciders**: OrgDown product owner and maintainers
* **Supersedes**: `ADR-0263`
* **Scope**: `docs/design/prototype/app.html`, `docs/design/prototype/app.js`, `docs/design/prototype/styles.css`,
  `docs/design/prototype/notes/`, `docs/product/zh-cn/product-model.md`,
  `docs/research/first-screen-contracts.md`,
  `docs/research/today-product-philosophy.md`,
  `docs/research/references.md`, and future application implementation

## Context

`ADR-0263` made Today the product-visible home. The prototype then reduced
Today to a re-entry surface, but it still required a separate launch decision:
show Today, then ask the person to resume the note they were already writing.
That extra decision did not add a durable object or a new job. It made the
normal interrupted session take one more step than the work itself.

The journey review produced five ordinary starts:

1. resume the work that was open when the application was closed;
2. capture a thought before it is lost;
3. open the product without knowing what to do next and look for a meaningful
   way back into recent work;
4. look for patterns across material that has accumulated over time;
5. deliberately inspect commitments in tasks and the calendar.

The first two should not require a home selector. The third and fourth need
evidence, not a dashboard: past records, completed work, recurring themes and
connections the person can inspect. The fifth already belongs to tasks and the
calendar.

A separate Today surface competes with those destinations without owning a
distinct source of truth. It is also easy to turn into a queue or an AI feed.
The product therefore returns to a simpler first-screen contract:

> Open the work that was open, or open the place where any new work can begin.

The record remains the product's identity and its source of truth. Reflection is
still a real job, but it is a deliberate destination with two distinct working
modes: organising material and discovering evidence-backed connections.

## Decision

### 1. There is no Today surface or navigation destination

OrgDown does not have a product-visible **Today** page, navigation row, shortcut
or route. Calendar-day language remains **今天** where it names a date, due date,
planned day or task list.

The normal start contract is:

1. an explicit deep link or query string wins;
2. a valid active document is restored with its saved position;
3. when there is no active document, open **随记**;
4. an explicitly configured home-chat preference may remain a personal
   override, but it is not the default and does not create a second navigation
   destination.

The brand action returns to **随记**. There is no third start surface between a
restored document and the record.

### 2. The record keeps the capture contract

**随记** is the canonical record. It owns immediate capture, dated entries,
search, recovery and promotion into tasks or notes. `⌘N` / `Ctrl+N` and the
timeline capture dock are the quick-capture paths. A capture is saved before the
interface asks what it should become.

The product-facing name is **随记**. Internal addresses and storage identifiers
remain `/timeline`, `journal`, and `orgdown://journal/…` for compatibility.

### 3. The navigation names five stable places

The primary navigation is:

**随记 · 文稿 · 待办 · 日历 · 回看**

**回看** replaces the separate **回顾** and **洞察** navigation names. The two
old names described two parts of one act: deciding what to do with material, and
understanding what the material is becoming. Keeping them as separate
destinations made the person choose a mode before knowing which question they
had.

> Revised by `ADR-0266` (the readings were addressed by path) and `ADR-0288`
> (the readings are gone): the rail's fourth destination is **光阴** at
> `/insight`, one page holding the week's numbers, the statistics and the
> calendar. `整理` and `发现` were removed with their proposal surfaces.

### 4. Review is one route with two deliberate views

The review is addressed as `/review` with one of two views:

* `/review?view=organise` — **整理**. Process, promote, defer or dismiss a small
  set of unused records. A proposal names the records that were considered and
  writes nothing until the person accepts it.
* `/review?view=discover` — **发现**. Start with one evidence-backed sentence
  about a theme, connection or gap, then show the records and dates that
  support it. A weak or unexplainable signal is omitted rather than dressed up
  as a finding.

Both views read the same records, notes, tasks and workspace evidence. They are
not two stores and neither is an AI feed. The current view is view state and
must survive back/forward navigation through the URL.

The previous `/insights` reading is retained only as a compatibility redirect to
the discover view in a future implementation. No new `/today` route is
introduced.

### 5. The quiet reflection card uses evidence or stays absent

The sidebar may show one low-priority reflection card. It must lead with
evidence from the workspace, for example:

* `过去 7 天 · 23 条随记 · 5 篇文稿`;
* a named recurrence with its record count;
* a concrete gap with the records that establish it.

Selecting the card opens the discover view. It is not a badge, a streak, a
completion score or a generic encouragement. If there is no meaningful signal,
the card is hidden. The card never writes, promotes or completes anything.

### 6. The prototype and the product model use the same vocabulary

The user-facing destinations are **随记**, **文稿**, **待办**, **日历** and
**回看**. The old product labels **时间线**, **笔记**, **回顾** and **洞察** do
not appear as current navigation or page titles. They remain valid historical
terms, storage identifiers or user-authored content where changing them would
rewrite data.

**工作台** remains an internal view name for the note reading offered by
**文稿**; it is not a separate primary destination. The body, references and
canvas continue to be readings of one note (`ADR-0262`).

## Consequences

* A normal interrupted session resumes the active document without visiting a
  dashboard, and a fresh session opens the record directly.
* Quick capture stays one keystroke or one visible dock away, with no mandatory
  classification before saving.
* Tasks and the calendar keep their own jobs; the home does not become a second
  planning system.
* The review has one navigation row, one route and two explicit views, reducing
  the choice between “回顾” and “洞察.”
* The sidebar reflection card can disappear honestly when the workspace has no
  meaningful evidence.
* The application still needs an implementation slice to merge the current
  Review and Insights routes and to align the rail with this decision. This
  prototype is the design direction; it does not claim that the code already
  has the merged `/review?view=discover` behavior.

## Alternatives considered

* **Keep Today as the home.** Rejected: it adds a third surface between a
  restored document and the record without owning a distinct store or job.
* **Keep Today only as a resume card.** Rejected: the same result is achieved by
  restoring the active document directly; the card adds an unnecessary click.
* **Use 随记 only, with no reflection surface.** Rejected: resurfacing and
  evidence-backed discovery are distinct jobs that should not be forced into a
  chronological stream.
* **Keep 回顾 and 洞察 as separate destinations.** Rejected: they split one
  reflection intent and make the person choose a mode before knowing which
  question they have.
* **Make the sidebar reflection card a feed.** Rejected: it would introduce
  queue pressure and a second reason to open the application without a concrete
  evidence trail.

## Compliance

The decision is satisfied when:

* no current navigation, page title, shortcut or prototype route contains a
  Today surface;
* a fresh launch with no active document opens 随记;
* a launch with an active document restores that document and its saved
  position;
* the brand action opens 随记;
* `⌘N` / `Ctrl+N` opens the capture sheet and the dock remains available on the
  record;
* the four primary destinations are 随记, 文稿, 待办 and 光阴 (`ADR-0288`);
* 光阴 is one page at `/insight`, and the old review and calendar addresses
  redirect to it;
* the reflection card shows real evidence or is absent;
* no recommendation, reflection card or review proposal writes durable data
  without an explicit user action.

## Supersession note

This decision supersedes `ADR-0263`. `ADR-0263` remains readable as the record
of the earlier Today hypothesis; it is not the current home contract.
