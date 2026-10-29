# ADR-0278: Tasks Read as Tabs and the Work in Hand

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0124` (the list and its panel), `ADR-0142` (the page header)
* **Scope**: `apps/web/src/pages/TasksPage.tsx`,
  `apps/web/src/pages/TasksPage.test.tsx`, `docs/design-system.md`

## Context

The task views (我的一天, 计划, 等待 / 搁置, 重要, 全部) are addresses
(`?list=`), but the page only offered them as a control below `md`, where the
rail is gone. On a desktop the list you were on was the only list you could
reach: the other four existed as URLs nothing on the page linked to. The
prototype puts the lists above the work as tabs and gives the page a header that
names the day.

The prototype also shows a block above the list — 「现在做」 — with one task and a
clock. That block has no model behind it: the files say what is open, not what
the reader intends next.

## Decision

### 1. The lists are tabs, at every width

`PageBody` opens with a `role="group"` labelled 切换清单: one pill per view,
`h-[26px]`, `rounded-[8px]`, the chosen one on `bg-bg-active-pill` with an inset
ring, each carrying its icon and its count. The group is drawn at every width and
is no longer `md:hidden`.

The rail keeps its single 待办 destination; the views are the page's own mode
switch, not five more destinations, which is why they live above the work rather
than in the rail.

### 2. The header names the day

`PageHeading` keeps the view's name as the title and takes the date as `meta`:
`M月D日 ·` at `text-label`, `tabular-nums`, before the description. The
description stays the sentence it was (`N 项未完成 · 共 M 项`), so the header reads
as *which list, which day, how much* without becoming a stat block.

`我的一天` is only meaningful against a date, which is why the date belongs next
to the name rather than inside the list.

### 3. 「现在做」 is the clock, and only the clock

The block appears when — and only when — a clock is running, and it shows that
task: its total, its title in `font-content-serif text-h1-m`, its due state, a
primary **停止**, and a quiet **打开这一件**. It is bounded by the page's own
hairlines (`border-y`), not boxed.

It is deliberately not a recommendation. Picking the head of the list would be the
page deciding what the reader should do next, and the list's own order already
says what is first. A block that claims to know would be wrong every time the
reader is doing something else — and it would draw every task's title twice,
which is also what made the first version of this page fail thirty-two tests.

The block is absent in the board layout and in 等待 / 搁置: a board is read as a
whole, and waiting work is not in hand by definition.

### 4. No margin: each of the prototype's three widgets costs more than it gives

The prototype puts 时间去了哪里, 本周的重心 and 一个提醒 beside the lists. None is
built, and each for its own reason:

* **时间去了哪里** is read from every document's `CLOCK:` lines (`time-report`).
  The review's 发现 view pays that cost because the whole workspace is its
  subject; a list page reading every bucket and note to fill a column is the
  cost this page's own clock code says it avoids.
* **本周的重心** needs a chosen focus. The workspace has no priority or focus
  field, and inventing one is a second place to keep in step with the files.
* **一个提醒** is already said. A due deadline raises the floating notice with the
  same title, the same detail and the same way in; a card in the margin would be
  that sentence twice.

The page is therefore one column at every width: the lists, the clock when one
is running, and the work.

## Consequences

* Every list is one press away at every width, and the rail no longer has to be
  present for the page to be complete.
* The chosen view is still the address (`/tasks?list=…`), so a tab press is a
  navigation the back button understands, and the tab row is scrollable-free —
  five pills wrap on a narrow window rather than scrolling sideways in a strip
  the reader cannot see the end of.
* The date is a stamp, not a control: nothing on the page changes the day. 我的一天
  is a saved selection, not a calendar.
* With no clock running the page goes straight from the tabs to the work. The
  first row is the first thing to read, which is the point of dropping the block.
* The page has no second column, so the lists keep their measure on a wide
  window and the board keeps its three lanes.
* Starting a clock from a row makes the block appear above it; stopping it from
  the block makes the block leave. The row and the block are the same clock
  (`F-TPM-007`), and `TasksPage.test.tsx` holds that both ways round.

## Alternatives considered

* **Keep the tabs only below `md`.** It was the original arrangement and the
  reason the page felt incomplete on a desktop: the rail is navigation, not a
  mode switch, and a list you cannot leave is a list you cannot compare.
* **Tabs that hide the other lists (real tabs).** The views are filters over one
  workspace, not separate pages; the URL keeps saying `/tasks`, and the chosen
  view is remembered per workspace.
* **A 「现在做」 that falls back to the head of the list.** It reads as advice and
  is wrong whenever the reader is doing something else; it also duplicates the
  first row's title on screen.
* **Five separate routes (`/tasks/day`, `/tasks/planned`, …).** The view is a
  preference of the reader, not an address worth linking to; a link to `/tasks`
  should open the list the reader was last in.
* **Put the date in the description sentence.** `N 项未完成 · 共 M 项 · 10月28日`
  makes one sentence carry three facts; the date is a label for the whole page
  and belongs beside the name.

## Compliance

* `TasksPage.test.tsx` holds the page's contract: the tab group is present and
  not `md:hidden`, the date is beside the title, the block is absent with no
  clock, appears on start, and stops the clock from its own button.
* `hit-target-probe` measures the tabs at every route, `count-style-probe`
  requires their counts to be `tabular-nums`, and `content-surface-probe`
  requires the list and the board to be continuous rules rather than cards.
