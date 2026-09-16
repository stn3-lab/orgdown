# ADR-0229: The ISO Spelling Is a File Name, Not a Label

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (found by taking §9's date rule literally and
  scanning the six screens for it: seventeen labels were printing `2026-09-17`)
* **Scope**: `apps/web/src/features/emerging-themes/components/EmergingThemesSection.tsx`,
  `apps/web/src/shared/lib/date/format-captured-at.ts` (`formatCardDay`),
  `apps/web/src/shared/lib/date/task-due.ts`, `scripts/spoken-dates-probe.mjs`;
  `docs/design-system.md` §9, `docs/guides/ui-probes.md`

## Context

§9's first rule is one sentence with two examples:

> Dates are written as they are spoken: `2026年9月7日 周一` in a heading,
> `9月7日 19:59` on a card. **The ISO spelling is a file name, not a label.**

This is a rule that breaks **invisibly**. `2026-09-17 · 一段摘录` reads perfectly
well on its own; it is only wrong beside the same page saying `9月17日`, and
nobody looks at both at once. That is exactly what was happening on the insights
page: 「还没有名字的主题」 printed the day of every piece of evidence as
`2026-09-17` (**17 rows** with the demo workspace) while 「值得重温」, on the same
screen, used the spoken form.

The rule had been written, and the rest of the application followed it — the
timeline's headings, the ruler, the entry cards, the task list's due dates. One
component did not, and nothing was looking.

## Decision

### 1. A card's day has one spelling, in one place

`formatCardDay(day)` — `9月7日`, with the input returned unchanged when it is not
a day — joins `formatJournalDay` in `shared/lib/date/format-captured-at.ts`. The
`task-due` module's private `shortDay` was the only implementation of that
spelling; it now **is** `formatCardDay`, so a card in the task list and a card in
the insights list cannot drift apart again.

### 2. The evidence row speaks its day

`EmergingThemesSection` renders `${formatCardDay(document.day)} · ${excerpt}`. A
note has no day (`findNeighbourhood` gives notes `''`), and then the excerpt
stands on its own rather than being preceded by a lone separator — the empty case
is handled rather than left to look like a missing value.

### 3. The probe subtracts the places an ISO date is right

`scripts/spoken-dates-probe.mjs` walks the six screens, collects every visible
text node holding an ISO date, and removes the four places that spelling belongs:

* **the editor** — it shows the file, and the author may have typed a timestamp;
* **rendered Org text** (`.font-content`) — the author's own words, previewed;
* **a clipped preview** (`line-clamp`) — the same thing, cut short;
* **a path** (`journal/…`, `notes/…`, or a name ending `.org`/`.md`/`.zip`) —
a file name, which is what §9 says the ISO spelling is for.

What is left has to be zero.

## Consequences

* Before: 17 labels spelled a day the way the file is named. After: **0 across
  the six screens**, held by a probe.
* The short spelling has one implementation outside the export package, so the
  next surface that shows a day in metadata has something to call rather than
  something to copy.
* A future surface that prints `day` raw fails the probe by name, with the
  offending text in the message.

## Named, not hidden

* **Not a check of what the author wrote.** A note that discusses
  `2026-09-14` is the author's own text and is left alone; the exclusions above
  are exactly that boundary, written down rather than assumed.
* **Not the other two rules of §9.** Counts (`text-label` + `tabular-nums`, never
  a sentence) and empty states (one line, what to do next) are their own rows.
* **Not the headings.** The probe forbids ISO dates in *labels*; that a heading
  uses the long spoken form is checked by the pages' own tests through
  `formatJournalDay`.

## Alternatives considered

* **Use `formatJournalDay` in the evidence row.** Rejected: §9 gives the long
  form to *headings* and the short one to *cards*, and this row is metadata
  inside a card. The rule is a spelling, so following it halfway would be a
  different inconsistency.
* **Leave the ISO day and change the rule.** Rejected: the rule exists because a
  stream of days is *read*, and the same screen already reads them correctly.
* **Only fix the component.** Rejected without the probe: the whole reason this
  survived is that the mistake is invisible to review, and a fix nobody checks is
  a fix that comes back.

## Compliance

* `EmergingThemesSection` renders the spoken day, with the empty case handled.
* `formatCardDay` has two unit tests next to `formatJournalDay`'s, and
  `task-due`'s due dates still read `计划 9月11日`.
* `scripts/spoken-dates-probe.mjs` — six routes, **0 ISO dates in labels**.
  **Falsifiable, measured**: reverting the component to `{document.day} · …`
  makes the probe fail on `/insights` with
  「✗ /insights「2026-09-17」 block truncate text-label text-text-disabled」
  (four of the seventeen printed); restoring it is green again.
* `pnpm verify` stays the gate; the probe is listed in `docs/guides/ui-probes.md`.
