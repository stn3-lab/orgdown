/**
 * When this workspace wants to be nudged into a review (`F-LR-003` US3.6).
 *
 * The rest of the review already exists: the journal can review today or this
 * week, with the user's own agent, and the answer can be kept as a note. What
 * was missing is *the moment* — a review nobody remembers to start is a feature
 * nobody uses, and the PRD files that gap as "需要通知调度".
 *
 * Three restraints, the same ones the agenda's reminders carry (`ADR-0042`),
 * because a nudge that ignores them teaches people to dismiss nudges:
 *
 * * **Asked for.** Off until the user names a day and an hour.
 * * **Once.** One occurrence per day, and **what has been said is remembered
 *   beside the workspace** (`ADR-0165`): closing the window and opening it again
 *   the same evening used to ask again, and a due evening nobody was there for
 *   used to go unmentioned. Neither is a fact about the notes, which is why the
 *   record lives in `.orgdown/reminders.json` and not in the text.
 * * **Not a missed alarm.** A nudge fires from its hour onward, so opening the
 *   window at nine in the evening still offers the review that was set for six.
 *   The subject is the week, not the second — and one that was missed altogether
 *   is offered **once**, on the next look, because the week it was about is at
 *   most a week gone.
 */
import type { ReviewSchedule } from '@/shared/lib/settings/review-reminder';
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';

/** Which occurrence is due, and whether it is behind us. */
export interface DueReview {
  /** The local day the occurrence fell on, `YYYY-MM-DD` — its key. */
  readonly id: string;
  /** Whether the moment is behind us rather than today. */
  readonly missed: boolean;
}

/**
 * The most recent moment the workspace asked to be reminded at, or `null`.
 *
 * Always within the last seven days: today if the hour has come, otherwise the
 * same weekday a week ago — which is what makes "you missed it" a sentence about
 * last week rather than about a month nobody remembers.
 *
 * @param schedule - The day and hour the workspace named.
 * @param now - The moment to judge.
 * @returns The occurrence's key, `YYYY-MM-DD`.
 */
const mostRecentDue = (schedule: ReviewSchedule, now: Date): string => {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const back = (today.getDay() - schedule.weekday + 7) % 7;
  // Today is only the most recent moment once its hour has come: before that,
  // the one behind us is last week's.
  const days = back === 0 && now.getHours() < schedule.hour ? 7 : back;
  return toLocalDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days));
};

/**
 * Which occurrence is worth saying, given what has already been said.
 *
 * @param schedule - What the workspace asked for, or `null` for "do not".
 * @param now - The moment to judge.
 * @param asked - The occurrence last offered (`ADR-0165`), or `null` when none
 *   ever was.
 * @returns The occurrence, or `null` when there is nothing to say.
 */
export const dueReviewOccurrence = (
  schedule: ReviewSchedule | null | undefined,
  now: Date,
  asked: string | null = null,
): DueReview | null => {
  if (schedule === null || schedule === undefined) {
    return null;
  }

  const id = mostRecentDue(schedule, now);
  /*
   * Everything at or before the last occurrence offered has been said: a record
   * is what stops the same evening being offered twice, and it also stops an
   * *older* moment being dredged up after a newer one has been dealt with.
   */
  if (asked !== null && id <= asked) {
    return null;
  }

  /*
   * Nothing remembered is a workspace that has never been reminded — and a
   * workspace that has never been reminded has nothing to have missed. So the
   * first nudge is always today's: turning the setting on must not produce a
   * complaint about last Friday.
   */
  const today = toLocalDay(now);
  if (asked === null && id !== today) {
    return null;
  }

  return { id, missed: id !== today };
};

/** What the nudge says about itself, so two surfaces cannot word it differently. */
export interface ReviewNudge {
  /** The occurrence this belongs to. */
  readonly id: string;
  /** Why there is a nudge: the schedule came round, or a task has settled. */
  readonly kind: 'schedule';
  /** The line above the offer. */
  readonly title: string;
  /** Why now. */
  readonly detail: string;
  /** Where the button leads: the week's review, opened by the address. */
  readonly href: string;
}

/**
 * Whether to show the nudge, and what it says.
 *
 * @param schedule - What the workspace asked for.
 * @param now - The moment to judge.
 * @param seen - Occurrences already shown in this session.
 * @returns The nudge, or `null`.
 */
export const reviewNudge = (
  schedule: ReviewSchedule | null | undefined,
  now: Date,
  asked: string | null = null,
): ReviewNudge | null => {
  const due = dueReviewOccurrence(schedule, now, asked);
  if (due === null) {
    return null;
  }
  const { id, missed } = due;

  return {
    id,
    kind: 'schedule',
    title: missed ? `${formatJournalDay(id)} 的回顾还没做` : '该做这一周的回顾了',
    detail: missed
      ? '那一周写下的东西还等着被读一遍——现在做也来得及。'
      : '回顾是日记里唯一需要主动做的事：它把这一周写下的东西读一遍，找出该接上的线头。',
    /*
     * The address carries the request, the way search does (`/?q=`): the nudge
     * can be shown anywhere, and the page it leads to knows how to open itself
     * on the week's review.
     */
    href: '/timeline?review=week',
  };
};
