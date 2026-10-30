import type {
  JournalBucket,
  JournalGranularity,
} from '@orgdown/orgdown-core';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import type {
  JournalEntryRef,
  WorkspaceClockRecord,
  WorkspaceTask,
} from '@/entities/journal-entry/api/journal-repository';
import { dateOf, dayOf } from '@/shared/lib/date/day-arithmetic';

/** The stretch of days the review header names, both ends included. */
export interface ReviewWeek {
  /** Monday of the week, `YYYY-MM-DD`. */
  readonly start: string;
  /** Sunday of the week, `YYYY-MM-DD`. */
  readonly end: string;
}

/** What the review's time view says about the week before it draws a calendar. */
export interface WeekStats {
  /** Records captured in the week. */
  readonly records: number;
  /** Minutes recorded against tasks that started in the week. */
  readonly trackedMinutes: number;
  /** Deadlines that fell in the week and were finished. */
  readonly promisesDone: number;
  /** Every task whose deadline fell in the week. */
  readonly promisesTotal: number;
}

/** Whether a local day falls inside the week. */
export const isInWeek = (day: string, week: ReviewWeek): boolean =>
  day >= week.start && day <= week.end;

/**
 * The journal buckets that can hold the week's records.
 *
 * The journal files itself by day, week or month (`journalGranularity`), so the
 * week cannot be asked for by name: the buckets that can contain it are the ones
 * whose own period starts between the week's first and last day. A month bucket
 * that began before the week but still covers it is included, because
 * {@link resolveJournalBucket} answers the same id for the week's own Monday.
 *
 * This is what keeps the time view from reading the whole journal to count one
 * week of it.
 *
 * @param buckets - Buckets newest first, as the repository lists them.
 * @param week - The week to read.
 * @param granularity - How the workspace files its journal.
 * @returns The buckets to read, in the order they were given.
 */
export const bucketsInWeek = (
  buckets: readonly JournalBucket[],
  week: ReviewWeek,
  granularity: JournalGranularity,
): readonly JournalBucket[] => {
  const first = resolveJournalBucket(dateOf(week.start), granularity).id;
  const last = resolveJournalBucket(dateOf(week.end), granularity).id;
  return buckets.filter((bucket) => bucket.id >= first && bucket.id <= last);
};

/** The day an entry is filed under, falling back to its bucket's own start. */
const dayOfEntry = (ref: JournalEntryRef): string =>
  ref.entry.day === '' ? ref.bucket.id : ref.entry.day;

/**
 * Counts the three numbers the time view opens with.
 *
 * Every one of them is read from a file: the records from the journal, the
 * minutes from the `CLOCK:` lines the tasks already hold (`F-TPM-007`), and the
 * promises from the deadlines written on tasks. There is no "深度" here — the
 * workspace has no way to say which minutes were deep work, and a number that
 * guessed would be the application telling somebody how they worked.
 *
 * @param entries - The week's buckets, already read.
 * @param clocks - Clock intervals that started in the week.
 * @param tasks - Every task the workspace holds, open and finished.
 * @param week - The week the numbers are about.
 * @returns What the row shows.
 */
export const weekStats = (
  entries: readonly JournalEntryRef[],
  clocks: readonly WorkspaceClockRecord[],
  tasks: { readonly open: readonly WorkspaceTask[]; readonly done: readonly WorkspaceTask[] },
  week: ReviewWeek,
): WeekStats => {
  const records = entries.filter((ref) => isInWeek(dayOfEntry(ref), week)).length;

  const trackedMinutes = clocks
    .filter((record) => isInWeek(dayOf(record.startedAt), week))
    .reduce((total, record) => total + record.minutes, 0);

  const due = (task: WorkspaceTask): boolean => {
    const deadline = task.task.deadline?.day;
    return deadline !== undefined && isInWeek(deadline, week);
  };

  return {
    records,
    trackedMinutes,
    promisesDone: tasks.done.filter(due).length,
    promisesTotal: tasks.open.filter(due).length + tasks.done.filter(due).length,
  };
};

/**
 * A minute count as the interface writes durations.
 *
 * @param minutes - Whole minutes.
 * @returns `0`, `45 分`, `3 小时`, or `3 小时 20 分`.
 */
export const formatTrackedMinutes = (minutes: number): string => {
  if (minutes <= 0) {
    return '0';
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `${String(rest)} 分`;
  }
  return rest === 0 ? `${String(hours)} 小时` : `${String(hours)} 小时 ${String(rest)} 分`;
};
