# ADR-0184: Where the Time Went, by Tag

* **Status**: Accepted
* **Date**: 2026-09-16
* **Deciders**: OrgDown maintainers (the backlog's `B3`, "按标签/项目分摊")
* **Scope**: `apps/web/src/entities/journal-entry/model/time-by-tag.ts` (new),
  `apps/web/src/entities/journal-entry/api/journal-repository.ts` (`clockByTag`),
  `apps/web/src/features/calendar/components/CalendarSourceList.tsx`,
  `apps/web/src/pages/CalendarPage.tsx`, `scripts/time-by-tag-probe.mjs` (new);
  `ADR-0002` (derived on every read), `ADR-0028` (a clock is a line),
  `ADR-0182`/`ADR-0183` (the corrections)

## Context

The time record answers "what did I spend on **this task**" (`clockTotals`) and
"what happened on Thursday" (`clockRecords`). The backlog's `B3` kept the third
question: *"按标签/项目分摊"* — this month's effort, by subject rather than by task.

The workspace already holds both halves of the answer: a clock is filed under a
task in a **document**, and a document carries the **tags** the user gave it. So
the report is derived from two facts the application already reads, with nothing
stored (`ADR-0002`).

What was not obvious is what "分摊" (apportion) should *mean* when a document
carries several tags. Dividing the hour equally between them is the literal
reading, and it is arithmetic nobody asked for: an hour on a note filed under
#技术 and #方法 is not half an hour of each, and a report that said so would be
inventing a number.

## Decision

### 1. An interval counts under **every** tag of its document

`timeByTag(documents)` adds each document's recorded minutes to each of its tags.
The consequence is deliberate and has to be said on screen: **the rows do not add
up to the total**. The alternative (dividing) makes them add up by inventing an
allocation rule, and this application would rather show a number it can explain.

**Time in a document with no tags is a row of its own** (`未打标签`), not a hole:
it is the answer to "how much of this is unclassified", and dropping it would make
every tag look bigger than it is.

### 2. The range is the one the reader is looking at

The report is drawn in the **calendar's own sidebar**, for the **same range the
grid is drawing** — the day, week, month or year on screen. A report about a
different stretch of time than the one in front of the reader would be a second
answer to "what am I looking at", which is the same rule that keeps the calendar
free of caches (`ADR-0028`). An interval is filed under the day it **began** on,
exactly as `clockRecords` does.

### 3. The sentence is part of the feature

Under the rows:

> 同一条记录带多个标签时，时间会算在每个标签下，所以各项相加会大于总时长。

A list whose rows deliberately exceed its total, with no explanation, reads as a
bug — and a reader who noticed would have no way to tell which of the two numbers
to trust.

## Consequences

* **Measured on the running application** (`scripts/time-by-tag-probe.mjs`, the
  demo workspace): 45 minutes recorded on the open task inside the entry tagged
  `#复盘` appear in that month's 「时间去向」 as `#复盘 · 0:45` with the sentence
  under it, and the block disappears when the calendar is turned to a month with
  nothing recorded.
* **Falsified the other way**: making the model divide evenly fails both the model
  test and the calendar's rendering test (the same hour must appear under both
  tags), which is the choice this record is about.
* **`B3` is down to its last item**: `CLOCKSUM` (and the calendar's own view,
  which exists). The three corrections are done, and so is the report.
* **Named, not hidden**: the limit is **twelve tags** (a sidebar, not a
  spreadsheet); the rows show minutes and not the documents behind them (the
  calendar grid is where a reader goes to see what a number is made of); the
  report is only in the wide sidebar — the narrow layout hides that column
  entirely; and a tag's *identity* here is its name, so `#读书` and `:读书:` are
  one row (`ADR-0024`).

## Alternatives considered

* **Divide the time equally between a document's tags.** Rejected: an invented
  arithmetic with no meaning, made worse by the fact that it looks tidy.
* **Attribute the time to the *first* tag only.** Rejected: which one is first is
  the order somebody typed them years ago.
* **Ignore untagged time.** Rejected: it would inflate every tag, and the size of
  the unclassified part is itself the useful fact.
* **Put it on the insights page, over the last thirty days.** Rejected for now:
  the calendar is where time is read and it already knows a range; a second window
  ("the last month") would be a second definition of "this month" in one product.
* **A tag row that opens the filtered task list.** Rejected for now: that filter
  does not exist, and inventing one inside a report is a bigger decision than this.

## Compliance

* `apps/web/src/entities/journal-entry/model/time-by-tag.test.ts` — every tag of a
  document, the untagged row, a tag written twice, ordering and the limit
  (**the first two fail against equal splitting**).
* `apps/web/src/entities/journal-entry/api/journal-repository.test.ts` — the
  report over a real workspace, including a clock outside the range.
* `apps/web/src/pages/CalendarPage.test.tsx` — the sidebar shows both tags of a
  two-tag note with the same hour, the untagged row, and the sentence (**fails
  against equal splitting**).
* `node scripts/ui-probe.mjs scripts/time-by-tag-probe.mjs --seed demo` — the
  measurement in Consequences.
* `pnpm verify` — the whole gate.
