/**
 * What a task's dates mean today (`F-TPM-001` US-TPM-001.3).
 *
 * An agenda is only useful if it answers "what do I owe, and when" — and Org
 * writes those as two different keywords, which is where reading them as one
 * date goes wrong:
 *
 * * `SCHEDULED:` is **when**: the day the user means to start, and the day the
 *   task surfaces on the list. A scheduled day that has passed is not a failure,
 *   it is a task that is on the plate (Things reads its "When" the same way).
 * * `DEADLINE:` is the promise to somebody else, and the only date a task can be
 *   **late** against.
 *
 * So a task with both surfaces on the earlier of the two and is late only
 * against the deadline: "planned for Friday, due Monday" appears on Friday, with
 * the deadline written beside it.
 */

import { formatCardDay } from './format-captured-at';

/** The dates a task may carry. */
export interface DatedTask {
  readonly deadline: { readonly day: string; readonly repeater: string | null } | null;
  readonly scheduled: { readonly day: string; readonly repeater: string | null } | null;
  readonly priority: 'A' | 'B' | 'C' | null;
}

/** Which slice of the list is on screen. */
export type TaskFilter = 'overdue' | 'today' | 'week' | 'undated';

/** Where a task's date falls, in the order the list shows it. */
export type DueBucket = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'none';

/** The buckets, in the order a plan reads: late first, someday last. */
export const DUE_BUCKETS: readonly DueBucket[] = [
  'overdue',
  'today',
  'tomorrow',
  'week',
  'later',
  'none',
];

/** What each bucket is called on screen. */
export const DUE_BUCKET_LABELS: Readonly<Record<DueBucket, string>> = {
  overdue: '逾期',
  today: '今天',
  tomorrow: '明天',
  week: '未来七天',
  later: '以后',
  none: '没有日期',
};

/** The day a task is due, or `null` when it carries no date. */
export const dueDayOf = (task: DatedTask): string | null =>
  task.deadline?.day ?? task.scheduled?.day ?? null;

/* The window's own numbers live in `shared`: settings are read before views are. */
export { DEFAULT_DEADLINE_WARNING_DAYS, MAX_DEADLINE_WARNING_DAYS, parseDeadlineWarningDays } from '@/shared/lib/settings/deadline-warning';
import { DEFAULT_DEADLINE_WARNING_DAYS } from '@/shared/lib/settings/deadline-warning';
import { daysBetween } from '@/shared/lib/date/day-arithmetic';

/**
 * Works out which bucket a task belongs to.
 *
 * The one place that decides what "late", "soon" and "someday" mean, so the
 * sections of a list and the filters over it cannot disagree.
 *
 * @param task - Task to classify.
 * @param today - Local day, `YYYY-MM-DD`, injectable for tests.
 * @returns The bucket.
 */
export const dueBucketOf = (task: DatedTask, today: string): DueBucket => {
  const deadlineDays =
    task.deadline === null ? null : daysBetween(today, task.deadline.day);

  // The one date that can be missed.
  if (deadlineDays !== null && deadlineDays < 0) {
    return 'overdue';
  }

  /*
   * What surfaces the task: whichever of its two dates comes first. A plan that
   * has arrived means "today", and so does a deadline that lands today.
   */
  const dates = [
    deadlineDays,
    task.scheduled === null ? null : daysBetween(today, task.scheduled.day),
  ].filter((days): days is number => days !== null);
  if (dates.length === 0) {
    return 'none';
  }

  const surface = Math.min(...dates);
  if (surface <= 0) {
    return 'today';
  }
  if (surface === 1) {
    return 'tomorrow';
  }
  // "Soon" means the rest of the working week ahead: tomorrow has its own
  // section, and a task due in eight days is next week.
  return surface <= 7 ? 'week' : 'later';
};

/**
 * Reports whether a task belongs to a filter.
 * @param task - Task to test.
 * @param filter - Filter on screen.
 * @param today - Local day, `YYYY-MM-DD`, injectable for tests.
 * @returns `true` when the task belongs.
 */
export const matchesFilter = (task: DatedTask, filter: TaskFilter, today: string): boolean => {
  const bucket = dueBucketOf(task, today);
  if (filter === 'undated') {
    return bucket === 'none';
  }
  if (filter === 'overdue') {
    return bucket === 'overdue';
  }
  if (filter === 'today') {
    return bucket === 'today';
  }
  return bucket === 'tomorrow' || bucket === 'week';
};

/** How urgent a task is, as far as the interface is concerned. */
export type DueTone = 'overdue' | 'today' | 'soon' | 'later' | 'none';

/** What to show beside a task, and how loudly. */
export interface DueDescription {
  readonly label: string;
  readonly tone: DueTone;
  /**
   * The other date, when a task carries both.
   *
   * The promise leads and the plan is mentioned quietly after it: one is what
   * somebody else is waiting for, the other is a note to self.
   */
  readonly note: string | null;
}

/**
 * A day as a person would write it on a card (`§9`).
 *
 * Shared rather than local since `ADR-0229`: the same short spelling belongs
 * wherever a day sits in metadata, and two implementations of it would drift.
 */
const shortDay = formatCardDay;

/**
 * Describes a task's date in words a person would use.
 * @param task - Task to describe.
 * @param today - Local day, `YYYY-MM-DD`, injectable for tests.
 * @param warningDays - How many days ahead a deadline is counted down; `0`
 *   turns the countdown off. Only a **deadline** is counted: a `SCHEDULED:` day
 *   is when somebody meant to start, and counting it down would turn a plan into
 *   a promise (`ADR-0029`). Days that have their own words — 今天, 明天, 昨天 —
 *   keep them: `截止 明天 · 还有 1 天` is the same thing said twice.
 * @returns The label and its tone.
 */
export const describeDue = (
  task: DatedTask,
  today: string,
  warningDays: number = DEFAULT_DEADLINE_WARNING_DAYS,
): DueDescription => {
  if (dueDayOf(task) === null) {
    return { label: '没有日期', tone: 'none', note: null };
  }

  const bucket = dueBucketOf(task, today);
  /*
   * A deadline inside the window is "soon" however far away it is in buckets: the
   * point of the window is that the list says so *before* it becomes 未来七天.
   */
  const remaining =
    task.deadline === null ? null : daysBetween(today, task.deadline.day);
  const inWarning =
    warningDays > 0 && remaining !== null && remaining > 1 && remaining <= warningDays;
  const tone: DueTone =
    bucket === 'overdue'
      ? 'overdue'
      : bucket === 'today'
        ? 'today'
        : bucket === 'later' && !inWarning
          ? 'later'
          : bucket === 'none'
            ? 'none'
            : 'soon';

  /** One date as a phrase, with the three days that have their own words. */
  const phrase = (verb: string, day: string): string => {
    const days = daysBetween(today, day);
    if (days === 0) {
      return `${verb} 今天`;
    }
    if (days === 1) {
      return `${verb} 明天`;
    }
    if (days === -1) {
      return `${verb} 昨天`;
    }
    return `${verb} ${shortDay(day)}`;
  };

  const lead =
    task.deadline !== null
      ? { verb: '截止', day: task.deadline.day }
      : { verb: '计划', day: task.scheduled?.day ?? '' };
  const other =
    task.deadline !== null && task.scheduled !== null
      ? phrase('计划', task.scheduled.day)
      : null;

  // Only a deadline can be late, so this branch always leads with one.
  const label =
    bucket === 'overdue'
      ? `${phrase(lead.verb, lead.day)} · 逾期 ${-daysBetween(today, lead.day)} 天`
      : inWarning
        ? `${phrase(lead.verb, lead.day)} · 还有 ${remaining} 天`
        : phrase(lead.verb, lead.day);

  return { label, tone, note: other };
};
