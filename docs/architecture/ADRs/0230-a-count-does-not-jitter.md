# ADR-0230: A Count Does Not Jitter

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the second rule of §9, measured the same way
  as the first: two counts were written as ordinary text)
* **Scope**: `apps/web/src/pages/NotesPage.tsx`,
  `apps/web/src/pages/ReviewPage.tsx`, `scripts/count-style-probe.mjs`;
  `docs/design-system.md` §9, `docs/guides/ui-probes.md`

## Context

§9's second rule:

> **Counts** are `text-label` with `tabular-nums`, and never a sentence.

The reason is in the token's name. Proportional digits have different widths, so
a number that changes in place — `5 篇` becoming `12 篇` when a filter is applied
— pushes everything beside it sideways. `tabular-nums` is what the interface says
instead of jittering, and a missing one is invisible until somebody watches a
number change.

Two counts were written as ordinary text:

* the notes page's header, under 「笔记」: `5 篇` in `text-small` with no
  `tabular-nums` — while the rail's own count for the same list reads
  `text-label tabular-nums`;
* the review page's 「还没用过」 heading: `1 条` in `text-small`, also without it —
  while the notes list's 「固定 N」 beside a heading writes
  `text-label tabular-nums`.

Every other count in the application was already right (109 of them across the
six screens), which is what made these two worth fixing rather than re-deciding.

## Decision

### 1. Both counts become counts

The notes header's line is `text-label tabular-nums text-text-disabled`; the
review heading's count is `text-label font-normal tabular-nums
text-text-secondary`. Neither changes what the screen says — one is a count that
now keeps its place, and the tokens are the ones the rest of the interface
already uses for the same job.

### 2. The probe asserts the half that a machine can decide

`scripts/count-style-probe.mjs` walks the six screens, finds every element whose
**whole** text is a count (a number, optionally `4 / 5`, optionally a unit —
篇、条、个、天、小时、分钟、项、次、张、位), and requires
`font-variant-numeric: tabular-nums`. It prints how many counts each screen has,
so a screen that quietly loses all of them is visible rather than passing.

The author's own writing, the editor and clipped previews are not counted: a
number inside a sentence is prose, and prose is not a count label.

### 3. Falsifiable by writing a count as text

**Measured**: putting the review heading's `1 条` back to
`text-small font-normal text-text-secondary` makes the probe fail with
「✗ /review「1 条」 text-small font-normal text-text-secondary」 and
「/review：有 1 个计数没有 tabular-nums（§9：数字会抖动）。」; restoring the
tokens is green again.

## Consequences

* 109 counts across the six screens are held to `tabular-nums`, and the two that
  were not are among them.
* The next surface that shows a count gets a failure with its own text in the
  message rather than a shifting layout somebody notices later.
* The §9 pair of rules is now both measured: dates by `spoken-dates-probe.mjs`,
  counts by this one.

## Named, not hidden

* **Not the `text-label` half.** The probe asserts `tabular-nums`, because a
  count's *size* legitimately varies: the rail's statistic is `text-h1-m` on
  purpose (a number somebody is looking at), and the rule's own reason is about
  jitter, which only the numeric variant decides. Where a count sits inside a
  heading, `text-label` is applied by hand — the two fixes above — and a future
  one is a judgement a reader can make from the screen.
* **Not "never a sentence".** Whether a count is prose ("这周写了 4 条") is not
  something a selector can decide; the probe measures the elements that *are* a
  count. The demo's own subtitles that read as sentences are left alone.
* **Not the numbers inside a table.** A calendar cell's day digits and a
  code block's numbers are content, not count labels, and the exclusions say so.

## Alternatives considered

* **Change the rule to `text-small`.** Rejected: every other count in the
  application already reads `text-label tabular-nums`, and the rule is the reason
  they do. Matching the rule is one edit; matching the outliers would be a
  redesign of the quiet layer.
* **Fix the two by hand and stop.** Rejected on the same grounds as `ADR-0229`'s
  probe: this is invisible to review, so it comes back.
* **Assert `text-label` in the probe too.** Rejected for the reason above: it
  would fail the rail's statistic, which is right as it is.

## Compliance

* `NotesPage`'s header count and `ReviewPage`'s heading count use
  `text-label tabular-nums`.
* `scripts/count-style-probe.mjs` — six routes, **109 counts, 0 without
  `tabular-nums`**.
* The mutation in §3 was measured and reverted.
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
