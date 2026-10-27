# ADR-0263: Today Is the Home, the Record Stays Timeline

* **Status**: Superseded by `ADR-0264`
* **Date**: 2026-10-25
* **Deciders**: OrgDown maintainer and product owner
* **Scope**: `docs/product/zh-cn/product-model.md`,
  `docs/research/today-product-philosophy.md`,
  `docs/research/first-screen-contracts.md`, `docs/design/prototype/notes/journeys.md`,
  `docs/design/prototype/app.html`, `docs/design/prototype/app.js`, and the future implementation of
  `apps/web/src/pages/HomePage.tsx`

## Context

The product model previously named Timeline as the default home. Timeline is
still the chronological source of truth: it owns capture, dated records, search
and promotion. It answers "what happened, and what did I just notice?"

That is not the same question a person asks after an interruption. On return,
the expensive step is reconstructing context: which piece of work was open, what
question remained unresolved, and whether anything now makes that work more
urgent than the alternatives.

The first-screen research found no universal home contract across knowledge
tools. Products successfully open on journals, source notebooks, last documents,
libraries, recent-content homes and capture destinations. The existence of those
contracts does not prove that combining them improves OrgDown. Real-user pain
evidence instead shows that an overloaded surface can become another queue and
that maintenance itself can suppress use.

The product owner decided that Today should become the formal home. The decision
is therefore not a visual preference. It establishes a different first question:

> After an interruption, what is the most valuable thing to re-enter, and why
> now?

Timeline remains the product's record. Today becomes the product's front door.

The product-facing name is **Today**. Internal route and code identifiers remain
`today`.

## Decision

### 1. Today is the default home

A launch without a deep link opens **Today**. The brand action also returns to
Today. Timeline remains one deliberate action away and keeps its own canonical
address, `/timeline`.

The default entry order is:

1. an explicit deep link or query string wins;
2. an explicit `chatPlacement=home` user override may replace the default;
3. otherwise, Today is the first surface.

The previously open document is evidence for Today's primary resume card. It
does not bypass Today automatically on a cold start. Returning to the exact
document remains a one-action operation from that card.

### 2. The product-visible name is Today

The product owner formally adopted **Today** on 2026-10-25. Use `Today` in
navigation, page titles, breadcrumbs, capture hand-offs and documentation when
naming the surface. Keep `today` for the internal route and code identifiers.

This is a name for the product surface, not a replacement for calendar-day
language. Dates, due dates, the Tasks list `我的今天`, and phrases such as
`今天 08:17` keep the Chinese word `今天`. Do not introduce `首页`, `Home` or
`今天视图` as a second product-visible name.

### 3. Today is not a second store

Today reads from Timeline, notes, tasks and calendar. It creates no second
timeline, task database or knowledge collection. Its only persistent state is
view state such as a dismissed recommendation; dismissing an item writes no
durable product object.

Today may recommend, but it must not silently:

* create a note or task;
* promote a capture;
* complete a task;
* move a record;
* change a calendar item.

Every recommendation must point to a real object and explain why it is relevant
now. If the application cannot explain that reason, it shows nothing.

### 4. The current prototype tests one primary job per visit

Today shows at most one primary recommendation and no more than three secondary
decisions. The priority order is:

1. resume recent work that is still useful;
2. otherwise, show one time constraint only if ignoring it changes the next
   action;
3. otherwise, surface one recent capture worth promoting;
4. otherwise, show an honest empty state with capture and Timeline links.

The product owner confirmed Today's name and default-home role on 2026-10-25.
The current prototype narrows Today to **re-entry only** as a design hypothesis.
That narrower scope is not part of this ADR and remains open. Under the
hypothesis, a time constraint may replace the primary card only when there is no
unfinished work and ignoring the constraint would change the next action.
Material organizing would remain a deliberate Review task rather than a second
job on Today.

The page does not become a dashboard, a full timeline, a full task list, an AI
feed, a statistics page or a mandatory daily-planning ritual. Planning and
review remain explicit modes with a beginning and an end.

### 5. Timeline remains the source of truth

The rename to **随记** and the route `/timeline` remain unchanged. Timeline
continues to own:

* immediate capture;
* dated records;
* search and recovery;
* promotion into tasks or notes;
* the original after promotion.

Today cannot replace those responsibilities, and it cannot introduce a parallel
record of what happened.

### 6. Home chat is an explicit override

The existing `chatPlacement=home` setting may still make the chat the visible
start surface for a person who deliberately chooses it. That choice does not
change the default product contract and does not make chat the home for everyone
else.

## Consequences

* The formal product model now names Today as the default home.
* `Today` is the single product-visible name for the surface; `today` remains
  the internal route and identifier.
* The prototype's `today` default now matches the formal home contract and its
  default state is reduced to one resume card, three next-step decisions and a
  quiet capture entry.
* The prototype renders four mutually exclusive Today states: resume, time
  constraint, material promotion and an honest empty state. It defaults to
  scope B (resume, time fallback, empty); `scope=A` and `scope=C` are explicit
  comparison modes. It does not fabricate a recommendation, quote, streak or
  statistic to fill the page.
* The future `HomePage` implementation must open Today before restoring a note
  automatically. The restored note appears in Today's primary resume card.
* `F-OE-005` US1 remains satisfied through one-action return to the exact
  document, but automatic restoration no longer takes precedence over the home.
* Timeline remains the source of truth and the destination for capture,
  chronology and search.
* The prototype currently tests a re-entry-only Today. It may surface a time
  constraint as the primary card under the priority ladder, but it does not host
  a parallel planning ritual or material-organizing queue. This scope is a
  separate open product decision, not a condition of Today's name or home role.

## Alternatives considered

* **Keep Timeline as home.** Rejected by the product owner: it answers "what
  happened" before "where should I re-enter?"
* **Open the last document automatically.** Rejected: it is a useful shortcut,
  but it cannot distinguish deliberate work from an accidental or stale tab and
  makes the home contract invisible.
* **Open a general dashboard.** Rejected: the research evidence shows that
  equal-weight modules compete and turn the home into another queue.
* **Open the chat by default.** Rejected: chat can accept a request but cannot
  promise the re-entry job without a visible object and reason.
* **Make Today a second task manager.** Rejected: tasks already own commitments;
  a second task store would violate `ADR-0002` and split the truth.

## Open follow-up

The scope of Today beyond being the home is not decided by this ADR. The
prototype tests re-entry only, including a time constraint when it changes the
next action. Treating Today as a planning surface, a review queue or a general
dashboard requires a separate product decision and a new or superseding ADR.

The superseded prototype scope record was removed when `ADR-0264` replaced this
decision. The current home and reflection contract is recorded in
`docs/design/prototype/notes/home-and-reflection-decision.md`.

## Compliance

The decision is satisfied when:

* product documentation names Today as the default home;
* navigation, page titles and breadcrumbs use `Today`, while calendar-day copy
  continues to use `今天`;
* a fresh launch with no deep link renders Today;
* Timeline remains reachable at `/timeline` and keeps its record semantics;
* Today has no independent durable store;
* a recommendation names a real object and a real reason;
* no Today recommendation writes without an explicit user action;
* the prototype and implementation tests reflect the same entry order.

The prototype reflects the confirmed home and naming decision and explicitly
labels its narrower re-entry-only scope as a hypothesis. Application
implementation remains a known gap in `apps/web/src/pages/HomePage.tsx`; it is
not a competing product decision.
