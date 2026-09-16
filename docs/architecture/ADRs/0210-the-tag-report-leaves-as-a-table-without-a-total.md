# ADR-0210: The Tag Report Leaves as a Table Without a Total

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the second half of `B3`'s "时间报表的
  CSV/JSON 导出", after `ADR-0209` did the task report)
* **Scope**: `apps/web/src/entities/journal-entry/model/time-by-tag.ts`
  (`timeByTagCsv`), `features/calendar/components/CalendarSourceList.tsx`,
  `pages/CalendarPage.tsx`, `include.test.ts`-style unit tests,
  `scripts/time-by-tag-probe.mjs`; `ADR-0184` (where the time went by tag),
  `ADR-0209` (the task report's own CSV)

## Context

`ADR-0209` let the **task** report leave as a spreadsheet. The **tag** report —
the calendar sidebar's 时间去向, which follows the grid's period — stayed on
screen, and it is the one people bill by: the labels they put on their notes are
the categories of their working life.

It is also the report with a rule that a spreadsheet cannot carry. `ADR-0184`
decided that an interval counts under **every** tag of its document, so the rows
deliberately do not add up to the period, and the sidebar says so in a sentence.
A file has no sentence — and a total row would be the one number in it that is
wrong.

## Decision

### 1. The file is the rows, in the sidebar's order

`timeByTagCsv(rows)` writes what the sidebar lists, in the same order (longest
first, then by name), with one row per tag and the untagged row as itself. No
minute is recomputed and nothing is merged.

### 2. The rule lives in the column's own name

```
标签,分钟（一条记录带多个标签时，会算在每个标签下）,时长,文档数
复盘,45,0:45,1
未打标签,120,2:00,3
```

The minutes column is named with the rule, so a person reading the sheet meets it
at the top of the column — the place the sidebar's sentence occupies on screen —
and a parser reads it as an ordinary string. **There is no total row**: the sum
of the rows is not the period, and a file cannot say which number a "合计" would
have meant. The period itself is in the file's name
(`orgdown-time-by-tag-2026年9月.csv`), which the page passes in — it is the page
that knows which stretch of time the grid is showing.

### 3. The same two CSV details as the other report

Quoting (a row's cell is quoted and its quotes doubled when it holds `,`, `"` or
a newline — tag names cannot hold those, the untagged row can hold nothing, and
the rule is shared rather than assumed) and a leading byte-order mark, because
Excel reads a UTF-8 CSV as the system code page without one and every tag here is
Chinese.

## Consequences

* Both reports the period can produce now leave the application: the task report
  (`ADR-0209`) and the tag report.
* The export says the same thing the sidebar says, in the only place a file can
  say it, and nothing about the report itself changes.
* The file name is where the period lives, which keeps the header on line one —
  the same rule the task report's file follows.

### Named, not hidden

* **A reader who sums the column gets a number bigger than the period.** That is
  the honest consequence of `ADR-0184`'s rule, and the file states it in the
  column's name; a total row would have hidden it behind a number that looks
  authoritative.
* **The period's own total is not in the file.** The repository's tag query
  returns rows and not the period's sum, and inventing one here would be a second
  answer to a question the grid already answers. Handing the report its own total
  is a small change to that query, and it is registered rather than done.
* **JSON is still not offered**, for the reason `ADR-0209` gives: one shape per
  export until a caller needs the other.

## Alternatives considered

* **A 合计 row.** Rejected: it would be the sum of the rows, which is not the
  period — the one number a reader would trust most and the only wrong one.
* **A sentence row above the header.** Rejected: it moves the header off line
  one, which breaks every reader that expects `header=0` — the same reason
  `ADR-0209` kept the period out of the file.
* **A "说明" row at the end.** Rejected: it is prose in a table, it puts a string
  in the minutes column (so a naive sum fails with a type error) or leaves the
  column with a wrong sum (if it does not), and neither is a decision this file
  can make for its reader.
* **Only export the task report.** Rejected: tags are how people bill, and the
  sidebar already computes exactly these rows.
* **Put the period in a column.** Rejected: the same value on every row is noise
  in a spreadsheet, and grouping by it would be a second way to say what the
  file's name says once.

## Compliance

* `apps/web/src/entities/journal-entry/model/time-by-tag.test.ts` — the rows in
  the sidebar's order, the rule in the header and **no** total row, the
  byte-order mark, and an empty period still producing a header.
* `node scripts/ui-probe.mjs scripts/time-by-tag-probe.mjs --seed demo` — the
  existing probe now also takes the file: 45 minutes recorded on the tagged task,
  the sidebar showing `#复盘 · 0:45`, then the export read back — the mark, the
  header with the rule, `复盘,45,0:45,1`, and no 合计. **Without the mark the probe
  fails** ("导出的 CSV 没有字节序标记，Excel 会把中文读成乱码").
* `pnpm verify` — the whole gate, which packages and checks the application.
