# ADR-0283: The Journal Names Itself, and Keeps What It Refers To Beside It

* **Status**: Accepted
* **Date**: 2026-10-29
* **Deciders**: OrgDown product owner and maintainers
* **Revises**: `ADR-0269` (the live end and the composer — unchanged), `ADR-0272`
  (one direction — unchanged), `ADR-0276` (the stream's painting layer —
  unchanged). This record changes the frame around the stream, not the stream.
* **Scope**: `apps/web/src/pages/JournalPage.tsx`,
  `apps/web/src/pages/JournalPage.test.tsx`,
  `apps/web/src/widgets/journal-stream/JournalContextRail.tsx`,
  `apps/web/src/widgets/journal-stream/record-filter.ts`,
  `apps/web/src/widgets/journal-stream/JournalBlock.tsx`,
  `apps/web/src/shared/components/layouts/PageFrame.tsx`

## Context

The prototype's journal screen has three things the product's did not:

* a **title** — 随记 with a subline of counts — where the toolbar carried history
  controls and a date;
* a **filter row** of kinds with counts, stuck under the toolbar;
* a **288px margin** holding the document the reader was working on, the record
  they had selected, and what the workspace noticed about it.

The product's page had a `sr-only` `h1`, a 今天/date breadcrumb, no way to narrow
the stream, and a single reading column. The prototype also classifies every
record as one of four kinds (`idea`, `quote`, `todo`, `log`), and that part
cannot be copied as it stands: OrgDown writes no `kind` property, and a filter
that guessed would be a second classification of somebody's diary.

## Decision

### 1. The page's name is drawn, and the counts come from what is loaded

`PageHeading` replaces the hidden `h1` and the date crumb. The subline is
`N 条本周 · N 条今天`, counted over the entries the page has read.

That is a smaller claim than "the workspace holds N this week", and it is the one
the page can stand behind: the buckets arrive newest first, so this week and
today are always complete, and the number never waits on a read of every file.
The date did not disappear with the crumb — it moved to the right end of the
filter row, where the prototype puts it.

### 2. The filter is a reading, not a classification

Three tags: **全部**, **下一步**, **读到这里**.

* 下一步 is a checkbox line — the mark that already draws a checkbox and the
  下一步 label on the row;
* 读到这里 is a record that remembers where it was read (`sourceUrl` or
  `capturedFrom`) — the mark that already draws the 读到这里 label.

Both are read by the same function the row uses, so a filter and its rows cannot
disagree. Nothing is written, and an ordinary capture stays an ordinary capture:
it is shown by 全部 and by nothing else.

The prototype's 想法 and 记录 are **not** implemented. The two words split free
text by a difference only the writer knows, and nothing in the file carries it;
a derived guess (length, time of day) would be the application telling somebody
what kind of note they wrote. A filter row with three tags that are true beats
one with five where two are invented.

A filter with nothing in it says so and offers 看全部, because the reader chose
the narrowing one click earlier.

### 3. The margin is drawn only when it has something to say

`PageWithMargin` composes a reading column with a second column of
`--app-context-width`. The journal puts three things in that column, all read
from state the application already holds:

* **继续工作** — the note the window still has open, by its title. It is the same
  fact the start address resumes to (`ADR-0026`), read here through
  `useOpenDocuments` and one note read. It can be put away for the visit.
* **选中的记录** — the record the reader has chosen, and only while they have
  chosen exactly one. A selection of five is a question about all five, which
  the bar at the bottom already asks. The three actions are the record's own
  destinations (成待办, 成文稿, 加入今天), written through the same `promote`.
* **机器建议** — the first entry of the relevance pass for the chosen record
  (`F-IA-005`), with its reason. It is absent when the pass found nothing, so
  the card never says "no suggestion".

With nothing to put in it, the margin is not drawn at all and the reading column
is centred exactly as before. A rail that is always there is furniture, and the
first thing a reader learns to ignore.

## Consequences

* The journal can be narrowed to its two marked kinds, and every count matches
  the rows the stream would draw.
* A reader with no open document and no selection sees the page exactly as it
  was: one column, one stream.
* The counts are about the loaded buckets. A workspace large enough to need the
  next batch says 14 条本周 for a week it has (the newest buckets), which is the
  only week it would claim.
* The margin costs one note read on the timeline, and only when a note is open.
* The filter row and the toolbar are both sticky; the row takes the slot
  directly under the toolbar, and the toolbar keeps the higher stacking order.
* On windows below `xl` the margin is not drawn: a second column would cost the
  text its measure. Everything in it is reachable from the record's own menu and
  the document tab strip.

## Alternatives considered

* **A stored `kind` property, written when the record is captured.** The
  prototype's own empty state says "没有分类，也没有必填项": asking for one before
  writing is the form the journal exists to avoid.
* **Deriving 想法 and 记录 from length or time of day.** It would give the five-tag
  row the prototype draws, and every tag would be a guess about intent.
* **Click-to-select on the stream.** The margin would then be filled by a click
  on any record, but selection mode already exists for the multi-record case
  (`F-IA-007`) and two selection models on one page is one too many.
* **An always-drawn margin with empty states.** It would hold its width for the
  majority of visits that have nothing to put in it.
* **A separate 继续工作 store.** The open-documents list already is that store,
  and a second one would be a second answer to "what was I working on".

## Compliance

* `JournalPage.test.tsx` asserts the drawn `h1` and the counts, the filter tags
  and their counts, the empty-filter answer, and the margin's selected-record
  actions leading to a real promotion.
* `record-filter.test.ts` pins the two marks, including a record that carries
  both (a checkbox line that was also captured), so the tags stay independent
  readings rather than a taxonomy.
* `journal-direction`, `continuous-stream`, `composer-capture`, `hit-target` and
  `type-scale` remain green, which is what says the frame changed and the stream
  did not.
