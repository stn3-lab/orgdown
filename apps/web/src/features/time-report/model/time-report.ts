import { clockedTasks, formatClockDuration } from '@orgdown/orgdown-core';
import { addDays } from '@/shared/lib/date/day-arithmetic';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';

/** One task's recorded time, as the report lists it. */
export interface TimeReportEntry {
  /** The task's text, as written. */
  readonly title: string;
  /** Minutes recorded against it in the period. */
  readonly minutes: number;
  /** How many documents the time is spread over. */
  readonly documents: number;
}

/** What the period adds up to. */
export interface TimeReport {
  /** Tasks with time on them, most time first. */
  readonly entries: readonly TimeReportEntry[];
  /** Minutes recorded in the period, over every task. */
  readonly total: number;
  /** How many days the period covers, for the heading to say. */
  readonly days: number;
}

/** Midnight local time on a `YYYY-MM-DD` day. */
const startOfDay = (day: string): Date => new Date(`${day}T00:00:00`);

/**
 * Where the time went (`F-TPM-007`, the report the feature document named).
 *
 * The answer is read out of the `CLOCK:` lines the workspace already holds —
 * there is no second store of time, and nothing here writes anything. Two
 * decisions are worth naming:
 *
 * * **tasks are grouped by what they are called**, across documents, because the
 *   question a report answers is "how much time did 写周报 take", and a task
 *   clocked in three weeks' entries is the same piece of work;
 * * **the period counts a clock by where it started**, which is the rule the
 *   reader in `orgdown-core` documents: an interval that began before the period
 *   and ran into it is one act, and splitting it would invent minutes the file
 *   does not have.
 *
 * @param material - Every document's text, as the insights page already loads it.
 * @param options - Today, how many days back to look, and the moment to measure
 *   a running clock against.
 * @returns The report.
 */
export const timeReport = (
  material: readonly DocumentMaterial[],
  options: { readonly today: string; readonly days: number; readonly now?: Date },
): TimeReport => {
  const { today, days } = options;
  const from = startOfDay(addDays(today, -(Math.max(1, days) - 1)));
  // The day after today, so today's clocks are inside the period.
  const to = startOfDay(addDays(today, 1));
  const totals = new Map<string, { minutes: number; documents: Set<string> }>();

  for (const document of material) {
    const seen = new Set<string>();
    for (const task of clockedTasks(document.text, { from, to, now: options.now })) {
      const key = task.title.trim();
      if (key === '') {
        continue;
      }
      const entry = totals.get(key) ?? { minutes: 0, documents: new Set<string>() };
      entry.minutes += task.minutes;
      /*
       * Counted once per document per task: a task clocked twice in one file is
       * one piece of work in one place, not two.
       */
      if (!seen.has(key)) {
        entry.documents.add(document.key);
        seen.add(key);
      }
      totals.set(key, entry);
    }
  }

  const entries = [...totals.entries()]
    .map(([title, entry]) => ({
      title,
      minutes: entry.minutes,
      documents: entry.documents.size,
    }))
    .sort((left, right) => right.minutes - left.minutes || left.title.localeCompare(right.title));

  return {
    entries,
    total: entries.reduce((sum, entry) => sum + entry.minutes, 0),
    days: Math.max(1, days),
  };
};

/**
 * The report as a spreadsheet (`F-TPM-007`, `ADR-0209`).
 *
 * People who track time want it in a spreadsheet: to add it to a month somebody
 * else bills for, to chart it, to keep it after the app is closed. What leaves
 * is what the card shows — one row per task, most time first, and the sum — with
 * the two things a CSV needs and a naive `join(',')` does not have:
 *
 * * **escaping.** A task is a sentence somebody wrote, and sentences contain
 *   commas and quotes ("写完《x, y》这一节"); a cell is quoted when it has to be,
 *   and a quote inside it is doubled, which is what RFC 4180 says and what every
 *   reader expects.
 * * **a byte-order mark.** Without one, Excel opens a UTF-8 CSV as the system
 *   code page and Chinese titles arrive as mojibake; with one, it does not. The
 *   mark is invisible in every other reader.
 *
 * The header is the first line: a "period" row above it would make the file
 * unreadable to anyone who parses it with `header=0`, and the period is what the
 * file's own name says (`orgdown-time-report-7d.csv`) and what the card says
 * above the button.
 *
 * @param report - The report to write.
 * @returns The file's text, ready to download.
 */
export const timeReportCsv = (report: TimeReport): string => {
  /** One cell, quoted when it has to be. */
  const cell = (value: string): string =>
    /[",\n]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value;
  /** One row of three cells. */
  const row = (title: string, minutes: number): string =>
    [cell(title), String(minutes), formatClockDuration(minutes)].join(',');

  return `\uFEFF${[
    '任务,分钟,时长',
    ...report.entries.map((entry) => row(entry.title, entry.minutes)),
    row('合计', report.total),
  ].join('\n')}\n`;
};
