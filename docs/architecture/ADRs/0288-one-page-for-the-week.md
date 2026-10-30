# ADR-0288: One Page for the Week, Called 光阴

* **Status**: Accepted
* **Date**: 2026-10-30
* **Deciders**: OrgDown product owner and maintainers (raised in use: 回看 asked
  the reader to choose between three readings of one place)
* **Supersedes**: `ADR-0281` (the frame and its three tabs), `ADR-0284` (each
  reading opens with one thing), `ADR-0213` (a note can ask to be seen — the
  list it fed is gone)
* **Revises**: `ADR-0266` (three destinations plus 回看 become three plus 光阴);
  the parts of `ADR-0264` that speak of review as three surfaces
* **Scope**: `apps/web/src/pages/InsightPage.tsx`,
  `apps/web/src/features/insight/components/InsightStats.tsx`,
  `apps/web/src/features/insight/components/InsightCalendar.tsx`,
  `apps/web/src/features/insight/model/week-stats.ts`,
  `apps/web/src/app/AppRouter.tsx`, `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `apps/web/src/shared/components/layouts/CompactBar.tsx`,
  `scripts/insight-page-probe.mjs`, and the probes whose route lists named the
  three readings

## Context

`ADR-0281` gave 回看 one frame and three tabs — 时间, 整理 and 发现 — and
`ADR-0284` decided what each tab opened with. Using it settled the question
differently: the tabs were not three questions. A reader who wanted to know
where the time went had to know in advance whether that was 时间 (the grid) or
发现 (the totals), and the week's numbers sat on one of them while the month
they described sat on the other.

整理 and 发现 also carried the application's most speculative surface: an
agent's proposals for what could be put together, for which documents to
revisit, and for tags that wanted a name. `ADR-0213` had given a note a way to
ask to be seen on a day, and its only reader was 整理's 「该重看的文稿」. In use
those proposals were the part of the page nobody opened the page for: the
statistics and the calendar were, and they were split across two tabs.

The name was wrong too. 回看 says the reader is looking back, but the calendar
is also where the week that is *coming* is written; and the page is the only
place that counts what was written at all.

## Decision

### 1. One page, one scroll, called 光阴

`/insight` is the address; the page's name is 光阴. It is one scroll, in this
order:

1. the header: the name and the Monday-to-Sunday range it is counting;
2. 本周 — 随记 / 计时 / 到期, the three numbers `ADR-0284` put above the grid;
3. 累计 — 条目 / 记录天数 / 字数 / 连续天数, plus the time report, the
   heatmap and the tag vocabulary (the part 发现 held);
4. 日历 — the toolbar, the four sizes, the source list and the selected day
   (the part 时间 held).

The numbers come first because they are the answer; the calendar follows
because it is the detail. Every figure and every event is still read from the
same files the timeline reads (`ADR-0002`), so the page cannot drift from what
is written.

### 2. 整理 and 发现 go, with what only they used

Removed: `OrganisePanel`, `DiscoverPanel`, `TimePanel`, `ReviewPage`, the
proposal model (`proposed-groups`), the due-note model (`due-notes`), the
AI proposal prompts (`propose-groups-prompt`, `revisit-prompt`,
`emerging-themes-prompt`, `tag-groups-prompt`), and the components, hooks and
models that only those panels imported (`RevisitSection`, `use-revisits`,
`revisit`, `revisit-picks`, `revisit-store`, `emerging-themes`, `tag-groups`).

Kept, because something else still reads them: `promote` (the timeline's own
promotion path), `#+REVIEW:` parsing in core and the weekly reminder
(`review-reminder`), `on-this-day`, `completed-task-review` and
`useEntryConsolidation`. The tag vocabulary keeps its rename and merge actions;
only the agent's grouping is gone.

**What is lost, said plainly:**

* `#+REVIEW:` has no reader on screen any more. A note can still declare the
  day it wants to be seen; nothing lists it. The keyword's parser, the note
  field and the reminder stay, so a later surface can read them again.
* The unused-record list's 变成待办 / 今天 actions are gone with 整理. Promotion
  from the timeline remains.
* The emerging-themes and tag-group proposals are gone. `SuggestionSurface`
  keeps their names so a workspace's stored rejections still parse.

### 3. The old addresses still arrive

`/review`, `/review/*`, `/calendar` and `/insights` redirect to `/insight`,
carrying the query and the hash: `scale`, `anchor` and `day` say which week and
which size somebody meant to open, and a hash names a section a link pointed at.

`⌘4` is 打开光阴. The chords and commands for the three readings are gone.

### 4. The rail card is renamed, and its shape is unchanged

The card that stood above the three destinations says 光阴 and opens
`/insight`; its figures, fill and place are what `ADR-0275` decided. The
compact bar's drawer follows the same rename.

## Consequences

* One page answers both questions the two tabs split: what the week held, and
  when something is due.
* The page is longer than any one reading was. The numbers and the calendar
  are read in one scroll instead of one click each; a reader who came for the
  calendar scrolls past the statistics.
* The AI proposal surfaces are gone from the application. Nothing in the
  workspace now asks the agent to group, pick or revisit. The suggestion
  feedback model survives only for the note-level suggestions that remain.
* `insight-budget-probe`, `insight-limit-probe`, `review-composition-probe` and
  `note-review-probe` are deleted with the surfaces they measured, and
  `insight-page-probe` measures the new composition.
* Every probe that named the three review routes now names `/insight`, so the
  routes they walk are five rather than seven.

## Alternatives considered

* **Keep the tabs and move the calendar under the statistics on 时间.** This
  leaves 整理 and 发现 as tabs whose content the reader did not ask for, and
  keeps two names for one question.
* **Keep 发现's proposals and drop only 整理.** The proposals were the reason
  the two tabs existed; without 整理, 发现's leads had nowhere to send a
  decision.
* **Name the page 回看 and change only its contents.** The calendar writes the
  future as well as reading the past, and the page is the application's only
  count of what was written — 回看 names neither.

## Compliance

* `InsightPage.test.tsx` holds the single heading and the order (statistics
  above the calendar); `InsightStats.test.tsx` holds the week's three numbers
  and the absence of proposal blocks; `InsightCalendar.test.tsx` is the former
  time-panel suite, unchanged except for its address.
* `App.test.tsx` follows `/review/discover?scale=week&anchor=…` to `/insight`
  with the query and hash intact.
* `scripts/insight-page-probe.mjs` measures the contract a unit test cannot:
  one `h1`, no view tabs, the section order, no proposal blocks, and no
  horizontal overflow at 1440 and 1024.
* `scripts/check-probes.mjs` holds the probe table to the directory.
