# ADR-0284: Each Reading Opens With One Thing

* **Status**: Superseded by `ADR-0288`
* **Date**: 2026-10-29
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0281` (the frame and the tabs — unchanged; this record fills
  the bodies it left to the readings), `ADR-0266` (回看 as one destination)
* **Scope**: `apps/web/src/features/review/panels/TimePanel.tsx`,
  `apps/web/src/features/review/panels/OrganisePanel.tsx`,
  `apps/web/src/features/review/panels/DiscoverPanel.tsx`,
  `apps/web/src/features/review/panels/*.test.tsx`,
  `apps/web/src/features/review/model/week-stats.ts`,
  `apps/web/src/features/insights/components/RevisitSection.tsx`,
  `apps/web/src/shared/components/ui/StatGrid.tsx`,
  `scripts/review-composition-probe.mjs`

## Context

`ADR-0281` gave 回看 one frame and three tabs and said, in as many words, that
what each reading opens with was not decided there. The prototype answers that
question for all three: the time view opens with four numbers over the month
grid, 整理 opens with a numbered ledger of proposals, and 发现 opens with a
single card that has its evidence under it and at most two actions.

The product's three readings opened differently:

* the time view opened on the calendar toolbar with no summary at all;
* 整理 put the agent's proposals **inside** 还没用过, under its heading and its
  explanation, after the reader had already scrolled past the list they were
  about;
* 发现 opened with a list of documents, every row the same size, so the
  strongest suggestion and the third looked equally worth a click.

Two of the prototype's numbers have no model behind them: **深度** (minutes of
deep work) and **可用时间窗** (free windows in a day). Neither is written
anywhere in the files, and the second needs a notion of what the reader is
available for that the workspace does not have.

## Decision

### 1. The time view opens with the week, counted

Three numbers above the calendar — 随记, 计时, 到期 — for the Monday-to-Sunday
stretch the page's own header names, whatever size the calendar is drawing
(`week-stats.ts`).

Each is read, never kept: the records from the journal, the minutes from the
`CLOCK:` lines the tasks already hold (`F-TPM-007`), and the deadlines from the
tasks. The journal read is limited to the files that can hold those days —
`bucketsInWeek` asks `resolveJournalBucket` for the week's first and last day, so
a workspace filed by month reads one file rather than every one, and a workspace
filed by day reads seven.

There is no **深度** row. A number that guessed which minutes were deep work
would be the application telling somebody how they worked; the row says 计时 and
means what it says. There is no **可用时间窗**: nothing computes free time, and
a window drawn from gaps between events would be a claim about the reader's
attention that no file can support.

### 2. 整理 asks for decisions in one ledger, before the lists it is about

The agent's proposals (`ADR-0036`) become a numbered ledger — `01`, `02` — each
row carrying its title, its reason, the records it was given, where accepting it
would put the result (会新建一篇文稿), and its two actions. The section comes
first: it is the only part of 整理 that asks anything of the reader.

Its heading carries the count and the button that asks the agent, because a
proposal section whose ask button lives in another section is a section that
looks empty until somebody finds the other one.

The refusal keeps its own word. It is 不是一件事 — "the agent grouped these
wrongly" — and not the prototype's 这次先不看, which means "not this week": the
product has no deferral for a proposal, and a button that promised one would
write nothing and hide a wrong grouping.

该重看的文稿 and 还没用过 keep their own order and their own work; only the
proposal ledger moved out of the latter's body.

### 3. 发现 opens with one lead

The revisit list is ranked, so its first row is drawn at reading size —
`font-content-serif`, `text-h3-d` — with the rest staying rows beneath it. It is
the same list, the same actions and the same writes; what changes is that a
reader who reads one row has read the strongest one.

It is a lead row rather than the prototype's card: this interface does not put
cards inside the work card (`ADR-0268`), and a document worth returning to is not
a different kind of object from the two below it — only a stronger one.

The prototype's single card can say "not enough evidence this week" and stop. The
product's list already has that sentence (「现在没有：最近写下的东西都还用着，或者
还不到回头看的年纪。」) and keeps the rest of the page below it, because the
numbers are still true when there is nothing to return to.

### 4. The row of numbers is one shared component

`StatGrid` and `StatCell` live in `shared/components/ui` and draw the band 发现
already had: a rule above and below, hairline dividers between cells, the number
at display size and the label under it. `lead` is the page's headline number and
`compact` is the time view's row under a toolbar.

The band is a `role="group"`, not a region: a page that draws twelve months
should not also list a thirteenth landmark for the row above them.

## Consequences

* The time view answers "what did this week hold" before it asks "which day".
  The row does not move when the calendar changes size, because it is about the
  week the header names rather than the range on screen.
* The calendar pays one week-scoped read of the journal and one of the clock
  records; a workspace filed by month pays for one file.
* 整理's first content is the thing that needs a decision, and the two lists
  under it are reference rather than an inbox to scroll through to reach the
  proposals.
* 发现 has one lead at most, and it is the list's own first row — no second
  ranking, no separate model.
* `StatCell` in `lead` size replaces the local `StatCard` in 发现, so the two
  rows cannot drift into two type scales.

## Alternatives considered

* **The prototype's four numbers, including 深度 and 可用.** Both need a model
  the workspace does not have; the first would be a guess and the second an
  invention. `ADR-0281`'s rule for the frame applies to the numbers too: the page
  says what it can stand behind.
* **Numbers for the visible range rather than the week.** A month view would then
  say "this month" under a header that says 本周 — two time spans in one screen.
* **Leaving the proposals inside 还没用过.** It is where they were, and it is the
  reason the section opened on an explanation of a list the reader had not yet
  seen.
* **Nesting the proposal rows as ledger items without numbers.** Four proposals
  are four decisions; without an index the reader cannot tell which one they
  just refused.
* **Cards for the stat band, as the prototype draws them.** Cards inside the work
  card are the one material this interface reserves for objects that can be
  picked up (`docs/design-system.md` §2).

## Compliance

* `week-stats.test.ts` pins the three counts, the bucket window at every journal
  granularity, and the duration wording; `TimePanel.test.tsx` asserts the row on
  a workspace whose week is the real one.
* `OrganisePanel.test.tsx` asserts the ledger's number and its destination line,
  and that a refused proposal is gone from it.
* `review-composition-probe.mjs` measures the composition in a browser: one `h1`,
  the addressed tab current, the number row above the calendar, the ledger before
  the lists, at most one lead above the totals, and no sideways scroll at 1440
  and 1024.
* The shell states `data-workspace-status` on its root (`Layout`), and
  `waitForWorkspace` in `scripts/lib/browser.mjs` waits for it. Measuring these
  pages exposed a class of probe failure that was not the page's: a toolbar
  paints before its files arrive, so a click on a setting landed in a workspace
  that had not resolved. The probes now wait for the workspace rather than for a
  clock (`docs/guides/ui-probes.md`).
