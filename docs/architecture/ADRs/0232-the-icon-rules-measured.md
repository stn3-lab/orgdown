# ADR-0232: The Icon Rules, Measured

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the last section of the design system with
  numbers in it that nobody had measured: §6, icons)
* **Scope**: `scripts/icon-style-probe.mjs`, `apps/web/src/pages/JournalPage.tsx`
  (two icons), `docs/design-system.md` §6, `docs/guides/ui-probes.md`

## Context

§6 states two things a browser can be asked about:

> Lucide (ISC licence), line style, one global stroke width of **1.75px** applied
> in `app/styles/index.css` … a single rule keeps every icon consistent.
>
> Sizes: 16px inline with `text-label` or `text-small`, 18px for toolbar
> buttons, 20px for the primary compose affordance.

**The stroke rule holds, and it holds harder than it looks.** `svg.lucide {
stroke-width: 1.75 }` beats the stroke width a Lucide component is given, so the
timeline's compose button — which passes `strokeWidth={2.25}` — still draws at
1.75. Measured across the six screens: **127 of 127 Lucide icons at 1.75px**. The
five marks that read as 1.8px are the calendar legend's hand-drawn tick, which is
not a Lucide icon and is outside this rule on purpose (it is a 12-unit drawing
rendered at 10px, where 1.75 would be too thin to see).

**The sizes sentence was out of date.** What the interface actually draws:

| Size | Where | Count |
| :--- | :--- | --: |
| 16px | a control's own icon, and the rail's destinations | 69 |
| 14px | the rows **inside** a list, and icons beside `text-label` | 39 |
| 18px | a toolbar button | 11 |
| 13px | a mark inside metadata | 8 |
| 10px | the calendar legend's tick | 5 |

Two of the sentence's three sizes are real (16 inline, 18 toolbar); **20px for the
primary compose affordance is drawn nowhere** — the compose button uses 18 like
its neighbours — and the two most common sizes after 16 (14 for list rows, 13 for
metadata) were not in the sentence at all. The rail is where the difference is
visible and deliberate: its **destinations** are 16px and the **rows of a list**
inside it are 14px, which is a hierarchy, not drift.

Two genuine slips were found and fixed: the timeline toolbar's 搜索 and 选择 pills
drew their icons at **15px** while every other icon beside `text-small` text is 16.

## Decision

### 1. Two icons become 16px

`<Search size={15} />` and `<ListChecks size={15} />` are 16, like the icons they
sit beside. One pixel, and no more one-off sizes.

### 2. The probe holds the stroke and the closed set of sizes

`scripts/icon-style-probe.mjs` walks the six screens and checks:

1. **every Lucide icon renders at 1.75px** — the rule is that one stylesheet line
   decides, so a component's own stroke width must not win;
2. **every icon renders at a size the interface declares** ({10, 13, 14, 16, 18}),
   which is what catches a one-off `size={17}` — how the two 15s existed;
3. and it **prints the distribution**, so a shift in the scheme is visible even
   when every individual size is legal.

### 3. §6's sentence describes what is drawn

The sizes sentence is rewritten from the measurement above, with the probe named
as the thing that holds it. This is the opposite of `ADR-0225`, and the difference
is worth stating: there the rule was **an outside standard** (WCAG's 24px) and the
product was wrong; here the rule was the product's own taste, the drawing is a
coherent scheme, and the sentence had simply not been kept up.

## Consequences

* The stroke rule is now measured, including the case it exists for: a component
  that passes its own `strokeWidth` still draws at the global width.
* A new one-off icon size fails a probe by name, and the distribution is printed
  on every run — so "the scheme changed on purpose" is visible rather than
  inferred.
* §6 no longer names a size (20) that nothing draws.

## Named, not hidden

* **Not a claim that 13 and 14 are interchangeable.** Seven icons beside
  `text-label` metadata are 13px and seven are 14px. Both are inside the declared
  set and the difference is a pixel at two sizes; if it matters, it is a future
  row (the paint is what a reader sees, and both read as "a small mark").
* **Not `svg` in general.** The rule is about Lucide icons; a hand-drawn mark
  (the legend's tick) is out of scope and says so in the probe.
* **Not a screenshot comparison.** The probe reads computed values; whether an
  icon *looks* right beside its text is still a reader's judgement.

## Alternatives considered

* **Make the app match the old sentence (16 / 18 / 20).** Rejected: 14px list rows
  in a rail whose destinations are 16px is a hierarchy somebody built and the
  listing reads well; changing 45 icons to satisfy a stale sentence would be a
  redesign wearing the word "consistency".
* **Leave the sizes unmeasured.** Rejected: the two 15s are exactly what the
  check catches, and they were invisible to review.
* **Assert the stroke with a hard-coded selector instead of the rendered value.**
  Rejected: the interesting half is that the global rule *wins over a component
  prop*, which only the computed value shows.

## Compliance

* Two icons changed from 15px to 16px; nothing else in the interface changed.
* `scripts/icon-style-probe.mjs` — six routes: **127 Lucide icons at 1.75px**, all
  132 icons inside the declared sizes, distribution printed
  (`16px×69 · 14px×39 · 18px×11 · 13px×8 · 10px×5`).
* **Falsifiable, both measured and reverted**: changing the global rule to
  `stroke-width: 2` fails the first check on every icon
  (「✗ / 16px stroke=2px 「时间线7」」); giving one icon `size={17}` fails the
  second (「✗ / 17px 「搜索」」).
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
