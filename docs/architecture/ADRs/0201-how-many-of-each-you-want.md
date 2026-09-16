# ADR-0201: How Many of Each You Want

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the boundary `F-IA-005` and the backlog both
  recorded as open: AC32, "the user can choose the types and the number")
* **Scope**: `apps/web/src/shared/lib/settings/insight-budget.ts`,
  `apps/web/src/features/insight-budget/**`, the five suggestion surfaces
  (`features/{insights,ai-search,old-knowledge,content-gaps,emerging-themes}`),
  `apps/web/src/shared/lib/settings/workspace-settings.ts`,
  `scripts/insight-budget-probe.mjs`; `ADR-0002` (a preference is a number in the
  user's own file), `ADR-0072`/`ADR-0073` (the ceilings), `ADR-0074` (the
  verdicts), `ADR-0068`/`ADR-0070`/`ADR-0071` (the five surfaces)

## Context

Five surfaces propose something to the reader: the note page's 相关发现, 旧知识
and 可能缺的一节, and the 洞察 page's 值得重温 and 还没有名字的主题. Each had its
own ceiling written into the code — twelve old notes, eight missing sections,
five picks, three themes — and those numbers are good defaults, which is exactly
what makes them bad laws: somebody who writes one note a day and somebody who
writes forty should not be handed the same list.

What existed was `ADR-0074`'s verdict on **one** suggestion ("不相关"), which
silences that document, that word or that section here. Nothing could say "this
kind of suggestion is not for me", and nothing could say "three, not twelve".

## Decision

### 1. One number per kind, in the workspace's own settings

`.orgdown/config.json` gains `insights`:

```json
"insights": { "revisits": 5, "discoveries": 5, "oldKnowledge": 12, "gaps": 8, "themes": 3 }
```

The defaults **are** the ceilings the five surfaces already had, so an existing
workspace behaves exactly as it did — a new preference that silently changed
behaviour would be a bug wearing a feature's clothes.

**Zero means the application stops asking**: the surface is not drawn, and the
two kinds that would call the user's own agent do not call. "None of these" and
"not this one" are different answers, and this is the first of the two the
product could give.

### 2. The number is a cap, never a quota

A kind shows **at most** that many. What exists is still decided by the rule or
the agent that finds it: asking for twelve old notes does not make twelve old
notes exist, and no surface invents an entry to fill the row.

### 3. One control per kind, where the other suggestion switches are

设置 ▸ 洞察 holds five rows, each a row of counts (`关`, 1, 3, 5, 8, 12) drawn
with the same `Segmented` control the deadline reminder uses. It sits beside the
capture-suggestion switch and the tag rules because it answers the same
question — *what may this application bring up without being asked* — and
because "none of these" belongs where the rest of them are set.

The counts are a small set rather than a free number field: every value in it is
a number this feature already works in, and a number field would need its own
validation, its own error state and its own focus ring for a value that is
either one of six or something the user could have typed into the file anyway.

## Consequences

* A reader can turn off the kind of suggestion they do not want, which is also
  the first setting in this application that **saves a model call** rather than
  only hiding its result.
* The ceilings stop being constants in five features and become one table with
  five names, which is what makes the question "how many old notes do we show"
  answerable in one place.
* Nothing else about the surfaces changes: the rules, the prompts, the stores and
  the verdicts are the same, and a workspace whose file says nothing is
  byte-for-byte as before.

### Named, not hidden

* **A reduced number still asks the agent for its own maximum.** The cap is
  applied where the list is built, not where the question is written, so asking
  for one revisit pick still sends a request that may name five. Turned to zero
  no request is made at all, which is the case that costs real money; carrying
  the number into the prompts' own budget is the next, smaller step.
* **The number is not per-surface-per-page.** There is one 旧知识 count for the
  workspace, not one for the note page in the morning and another in the
  evening; the settings file is the workspace's, and a preference that depended
  on where it was read would be a second kind of state (`ADR-0002`).
* **A count is not a filter.** "不相关" still exists and is still about one
  suggestion (`ADR-0074`); a number says how many, never which.
* **The 洞察 page's own numbers (统计) are not part of this.** They are readings of
  what the workspace contains, and a reading is not a suggestion to be turned
  off.

## Alternatives considered

* **A number field per kind.** Rejected for now: six meaningful steps cover what
  the five surfaces can produce, and a free number would need clamping,
  validation and an error state to protect the user from values this application
  would silently ignore.
* **One global "insight budget"** (how many suggestions in total). Rejected: the
  five kinds are different questions with different costs, and "I want three old
  notes but no themes" is the actual thing people want to say.
* **A per-page or per-session limit.** Rejected: it would be a second place where
  the answer lives, and the settings file is where the user's answers live.
* **Hide the section but still compute and ask.** Rejected: that is the version
  of this feature that keeps the bill and removes the panel.
* **Delete the constants and read the settings everywhere.** Rejected: the
  constants are still the defaults, and a feature whose default lives in the
  settings parser could not be understood without opening a file.

## Compliance

* `apps/web/src/shared/lib/settings/insight-budget.test.ts` — the old ceilings
  when nothing is set, zero kept as an answer, clamping from both ends, and a
  corrupt number costing one kind rather than the file.
* `apps/web/src/features/insight-budget/components/InsightsSection.test.tsx` — a
  row per kind, the picked number reaching the surface that reads it, and 关
  arriving as `0` (**the probe and these fail when the guard or the slice is
  removed**).
* `node scripts/ui-probe.mjs scripts/insight-budget-probe.mjs --seed demo` — a
  real browser: 值得重温 set to `1` in 设置 ▸ 洞察 shows exactly one card **after a
  full page load**, and set to `关` the panel is not on the 洞察 page at all
  while 还没有名字的主题 is still there. The reload is the point: what it measures
  is the number surviving the trip through the workspace file.
  **With the guard removed the probe fails** ("关掉之后「值得重温」还在页面上").
* `pnpm verify` — the whole gate, which packages and checks the application.
