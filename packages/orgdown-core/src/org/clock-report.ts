/**
 * The time a document's tasks were clocked for (`F-TPM-007`).
 *
 * The report half of time tracking: the writer (`clockIn`/`clockOut`) and the
 * per-task reader live in `clock.ts`, and the question "which tasks are these,
 * and what is a step a part of" belongs to `tasks.ts`. This module is the one
 * that asks both — kept apart rather than inside `clock.ts` because that file is
 * already imported *by* `tasks.ts`, and a cycle between two parsers is a bug
 * waiting for a bundler to make it real.
 */

import { readClockIntervals } from './clock.ts';
import { extractTasks } from './tasks.ts';
import { readTodoKeywords } from './keywords.ts';


/** Which clocks a report counts. */
export interface ClockReportRange {
  /**
   * Earliest start counted, or absent for "however far back the file goes".
   *
   * A clock is counted by the moment it **started**: an interval that began
   * before the range and ran into it is one act, and cutting it in half would
   * invent minutes the file does not have.
   */
  readonly from?: Date | null;
  /** Latest start counted (exclusive), or absent for "up to now". */
  readonly to?: Date | null;
  /** The moment a running clock is measured against. */
  readonly now?: Date | undefined;
}

/** One task's recorded time, as a report lists it (`F-TPM-007`). */
export interface ClockedTask {
  /** Task text: the headline without its keyword, or the checkbox's words. */
  readonly title: string;
  /** Zero-based line of the task in the document this came from. */
  readonly lineIndex: number;
  /** Total minutes recorded against it, its steps included. */
  readonly minutes: number;
}

/**
 * The time recorded per task in one document.
 *
 * The pair to `taskClockMinutes`, asked of a whole file: every task in it, with
 * what was spent on each. Where `taskClockMinutes` answers for one task out of
 * its own range, this answers for every clock in the file by asking **whose task
 * each one is**, which is the only way a report can avoid counting a minute
 * twice. Three rules follow, and they are the ones a reader would notice:
 *
 * * **the nearest task above a clock owns it** — a clock written in a heading's
 *   drawer is that heading's, and one written under a child heading is the
 *   child's, however deep the file goes;
 * * **a step's clock belongs to the task the step is part of** (`F-TPM-001`), so
 *   a checklist item that is a step of another is not a line of the report of
 *   its own;
 * * a **running** clock counts up to `now`, so a report does not need the file to
 *   have been written to be true.
 *
 * A clock belonging to no task at all is not in the report. It is still in the
 * file — this application did not write it, and a report is not the place to
 * guess what it meant.
 *
 * @param content - Whole document or entry.
 * @param range - Which clocks to count (see {@link ClockReportRange}).
 * @returns One entry per task with time on it, in the order the tasks appear.
 */
export const clockedTasks = (
  content: string,
  range: ClockReportRange = {},
): readonly ClockedTask[] => {
  const keywords = readTodoKeywords(content);
  const tasks = extractTasks(content, keywords);
  const byLine = new Map(tasks.map((task) => [task.lineIndex, task]));
  const from = range.from ?? null;
  const to = range.to ?? null;
  const options = range.now === undefined ? {} : { now: range.now };
  const totals = new Map<number, ClockedTask>();

  for (const interval of readClockIntervals(content, undefined, options)) {
    if ((from !== null && interval.startedAt < from) || (to !== null && interval.startedAt >= to)) {
      continue;
    }

    /* The task this clock was written under, nearest first. */
    let owner = null;
    for (let line = interval.lineIndex - 1; line >= 0; line -= 1) {
      const candidate = byLine.get(line);
      if (candidate !== undefined) {
        owner = candidate;
        break;
      }
    }
    if (owner === null) {
      continue;
    }
    /* A step is part of its task, all the way up. */
    while (owner.parentLineIndex !== null) {
      const parent = byLine.get(owner.parentLineIndex);
      if (parent === undefined) {
        break;
      }
      owner = parent;
    }

    const existing = totals.get(owner.lineIndex);
    totals.set(owner.lineIndex, {
      title: owner.text,
      lineIndex: owner.lineIndex,
      minutes: (existing?.minutes ?? 0) + interval.minutes,
    });
  }

  return [...totals.values()].sort((left, right) => left.lineIndex - right.lineIndex);
};
