# ADR-0209: The Time Report Leaves as a Spreadsheet

* **Status**: Accepted
* **Date**: 2026-09-17
* **Deciders**: OrgDown maintainers (the backlog's `B3`, which has carried "时间报
  表的 CSV/JSON 导出" since the report itself was built)
* **Scope**: `apps/web/src/features/time-report/model/time-report.ts`
  (`timeReportCsv`), `features/time-report/components/TimeReportSection.tsx`,
  `scripts/time-report-csv-probe.mjs`; `ADR-0184` (where the time went),
  `ADR-0002` (the file is the truth), `ADR-0085`-family exports

## Context

`ADR-0184` put "where did the time go" on the screen: a bar per task, the sum,
and a tag breakdown in the calendar's sidebar. Nothing put those numbers
anywhere else. People who track time bill it, chart it, or keep it after the
application is closed, and a card nobody can copy out of is a card they retype —
which is also how a spreadsheet ends up being a second, wrong copy of a
workspace that already holds the `CLOCK:` lines.

## Decision

### 1. The card exports itself, and nothing is recomputed

`timeReportCsv(report)` writes the report the section is showing: a header, one
row per task in the section's own order (most time first), and the sum. It takes
the `TimeReport` the card already has, so the file and the screen cannot
disagree about a minute — the same rule every export in this application
follows.

### 2. Two details a `join(',')` gets wrong

* **Escaping.** A task is a sentence somebody wrote, and sentences contain commas
  and quotes — the demo's own open task is `下周把"试一周"的结论写回 [[…]]`. A cell
  is quoted when it contains `,`, `"` or a newline, and a quote inside it is
  doubled (RFC 4180). The probe's row is a real one from the dataset, so the
  escaping is measured on text that needs it rather than on a fixture.
* **A byte-order mark.** Without one, Excel opens a UTF-8 CSV as the system code
  page and Chinese titles arrive as mojibake. With one, every other reader
  ignores it. The file therefore starts with `U+FEFF`.

### 3. The file is a table, and the period is in its name

The header is the **first** line: a "period" row above it would make the file
unreadable to anyone who parses it with `header=0`, which is the first thing a
spreadsheet or a script does. The period is what the card says above the button
and what the file's own name says (`orgdown-time-report-7d.csv`), and line
endings are LF like every other text this application writes.

## Consequences

* The numbers the application computes from the user's own files can leave as a
  file the user's own tools read, which is what "local-first" has to mean at the
  output end.
* Nothing about the report changes, and no workspace file is written: this is a
  download, and the truth is still the `CLOCK:` lines.
* JSON is not offered. A second shape of the same numbers is a second thing to
  keep in step, and the CSV opens in everything a person is likely to have; when
  a caller wants JSON it can parse this file.

### Named, not hidden

* **The tag breakdown (`ADR-0184`) is not exported yet.** It answers a different
  question ("where did the time go by label") and its rows deliberately do not
  add up to the total, so its file would need its own column saying so. Named
  here rather than quietly left out.
* **Nothing schedules or e-mails the file.** It is a download from the page that
  shows the report, like every other export here.
* **The file is not a backup.** The workspace is (`ADR-0180`); this is one report
  read out of it, and a spreadsheet built on it is a copy the user keeps.

## Alternatives considered

* **Export from the calendar's tag list instead.** Rejected for now: that list
  belongs to a month and its rows overlap (`ADR-0184`: one interval counts under
  every tag), so a file of it would need a sentence the CSV cannot carry; the
  task report has an unambiguous sum.
* **Put the period in a leading row.** Rejected: it moves the header off line one
  and breaks the readers people actually use.
* **No byte-order mark, and a note in the docs.** Rejected: the mojibake is
  invisible until somebody in China opens the file in Excel, and the mark costs
  nothing anywhere else.
* **Offer JSON as well.** Rejected: one shape per export until a caller needs the
  other, and a CSV is a superset of what anyone has asked for.
* **A "copy to clipboard" button instead of a file.** Rejected: the numbers are
  going into a spreadsheet, and a paste of tab-separated text is a worse file
  than a file.

## Compliance

* `apps/web/src/features/time-report/model/time-report.test.ts` — the header, the
  rows in the report's order, the sum, a title with a comma and a quote coming
  out quoted and doubled, the byte-order mark, and an empty period still
  producing a header and a zero row.
* `node scripts/ui-probe.mjs scripts/time-report-csv-probe.mjs --seed demo` — the
  real application: record a sitting on the demo's open task through 补一条, open
  洞察 ▸ 时间花在哪, press 「导出 CSV」, and read the downloaded file: the mark,
  the header, the task's row (quoted, with its own quotes doubled) and the sum.
  **Without the mark the probe fails** ("导出的 CSV 没有字节序标记，Excel 会把中文
  读成乱码").
* `pnpm verify` — the whole gate, which packages and checks the application.
