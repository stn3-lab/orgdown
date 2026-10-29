# ADR-0275: The Rail's Report Is Three Figures

* **Status**: Accepted
* **Date**: 2026-10-28
* **Deciders**: OrgDown product owner and maintainers (sixth pass of the Mist
  comparison)
* **Revises**: `ADR-0274` (the rail's report as a calendar — superseded),
  `ADR-0273` (the card's content)
* **Scope**: `apps/web/src/widgets/app-sidebar/AppSidebar.tsx`,
  `packages/design-tokens/src/tokens.css`, `scripts/theme-toggle-probe.mjs`,
  `scripts/shape-probe.mjs`, `docs/design-system.md`

## Context

`ADR-0274` drew the rail's report as a contribution calendar: fifteen weeks of
7px squares, the way GitHub reports a year. It was measured, tested and drawn in
both appearances, and the reader then replaced the request with a screenshot of
**Apple Journal's Insights card** and one instruction: copy that.

The screenshot is a rounded, filled card holding three figures:

```
Insights
12            43
Entries       Days Journaled
This Year     Words All Time
6,551
```

Read as a design, it is almost entirely contrary to Mist: a saturated indigo
fill, a gradient, white type, a heading that names the panel. What made the
reader stop at it is not any of that. It is the **content** — three numbers that
answer three different questions and need no chart to answer them:

* how much was written **this year** (a span, not a lifetime);
* how many **days** that was spread over (the habit, which a total hides);
* how much has been written **altogether** (the lifetime figure, which nothing
  else in the app says).

The reader's follow-up settled the boundary explicitly: *"the colour doesn't
need to be copied; only the content — colour and style should follow our own."*

## Decision

### 1. Three figures, no chart

The card carries:

| Figure | Scope | Why this one |
| :--- | :--- | :--- |
| `58` 条记录 · 今年 | this calendar year | A year is the span a person can remember writing; a lifetime figure next to a cadence would be two spans in one card. |
| `44` 记录天数 | this calendar year | The habit. Ten records on one day and ten over ten days produce the same total and are not the same year. |
| `4,150` 累计字数 | every day on record | The one lifetime figure: what the workspace has become. |

One figure is set large (`text-h1-m`, 30px, tabular), the other two small
(`text-h3-d`, 16px, tabular) beside it, each with its label under it. The
calendar is gone: a chart under three figures would be a fourth answer.

The two counters read from the same `repository.activity()` snapshot the review
page counts, so the rail's "this year" and the page's totals cannot disagree.
The card is computed in a single pass over the days (`characters` for every day,
`entries` and the day count for days in the current year); there is no second
read and no clock query, and the focus-time line that the calendar card carried
is dropped with it — the number it showed lives on 回看's time view.

### 2. The drawing stays Mist's

Everything the reference does to make the card feel like an achievement, this
card refuses, because the rail is a neutral plane (`ADR-0268`) and the work card
is the window's one surface:

| Reference | This card |
| :--- | :--- |
| indigo fill and a diagonal gradient | the rail's quiet panel, `bg-rail-card` — the same translucent white the card already had |
| white type | primary ink for figures, `text-secondary` for labels, `text-disabled` for the two scopes |
| a heading naming the panel («Insights») | `回看` and a chevron, the one line the card already had, and the link's own name |
| emoji-ish icons | two 12px Lucide marks at 1.6px, in secondary ink |

The card keeps its 12px radius, its 16px gap above the three destinations, its
`/review/time` address and the `bg-active-pill` state on any `/review/*` route.
Nothing about where it stands or what it does changed — only what is written on
it.

This is the narrower reading of the reference, and it is also the honest one:
a report is not a reward. The figures say the year was written; a gradient would
say the year was *scored*, which is a different product.

### 3. The ramp and the 1px radius leave with the calendar

`--app-heat-empty`/`--app-heat-1..4` and the `bg-heat-*` mappings are removed from
`packages/design-tokens/src/tokens.css`, because nothing else drew them. The
closed radius set returns to seven values plus a pill: the 1px step existed only
for a 7px day square, and `shape-probe` — which measures shapes at 8px and above
— had been taught to measure 7px squares by attribute for that one element. Both
exceptions go with the chart.

The review page's own heatmap is untouched: it draws 12px swatches at 3px, from
the same `buildInsights` model, and never used the rail's ramp.

## Consequences

* `theme-toggle-probe` removes the 15 × 7 grid block and asserts the card
  instead: one figure at least 28px, two smaller ones, all three a count, the
  card on `--app-bg-rail-card`, its figures in `--app-text-primary`, its labels
  visibly quieter, a 12px radius, no gradient anywhere in the rail, no chart, and
  no overflow of the rail's width. The token values are compared against
  variables resolved in the page rather than against hex literals, so a change of
  appearance cannot fail the probe for being the right colour.
* `shape-probe` drops the 1px row and the under-8px exemption; its distribution
  is back to `{3, 8, 12, 13, 18, 26, full}`.
* `AppSidebar.test.tsx` asserts the three figures and their values (`2`, `1`,
  and a positive character count for today's two seeds), the absence of
  `[data-activity-heatmap]`, `bg-rail-card` and the *absence* of a gradient.
* `docs/design-system.md` describes the card as three figures in the Chrome row
  and drops the density ramp from §3.
* `ADR-0274` is superseded, and says so at the top with the reason: its content
  decision (scope the card to a span, one link) survives; its drawing does not.
* The rail's build cost falls: one request (`activity`) instead of two, and the
  105-element grid and its per-cell classes are gone from every page render.

## Alternatives considered

* **The reference's card, drawn faithfully.** It would be the only gradient and
  the only white-type surface in Mist, on a rail the whole design language says
  is neutral. The reader's own instruction ruled it out.
* **A tinted card in `brand-primary` at low opacity.** Between the two: still a
  filled surface, still a second material, and the one accent in the window
  would then appear as a wash rather than as an action.
* **Keeping the calendar and adding the figures.** Five objects in a 160px card
  — the reader asked for one or the other.
* **Lifetime records instead of this year's.** Two lifetime figures side by side
  say nothing about how the year went, which is the question the card is nearest
  to answering.
* **A fourth figure (the streak).** The review page reports the streak, where
  there is room to say what it means. Four numbers in the rail would make the
  card a dashboard, which the rail is explicitly not.
