/**
 * What the agenda has to say *now* (`F-TPM-001`, `F-OI-006`, `ADR-0042`).
 *
 * A task list answers "what is there"; it does not answer "what is happening".
 * That second question is the one a reminder exists for, and both Org and this
 * product already hold the facts it needs: a `DEADLINE:` that is today, an
 * appointment whose hour has arrived.
 *
 * Three restraints are built into the rules rather than left to the interface:
 *
 * * **Today only.** A promise for next week is not a thing to interrupt anybody
 *   about, and a list that told them so would teach them to ignore it.
 * * **One at a time.** The notice is a nudge, not a queue.
 * * **Nothing is stored.** What was already said is remembered for the session —
 *   in memory, by id — because a reminder is about the present moment (`ADR-0002`
 *   has no room for a second store of what somebody was told).
 */

import { documentHref } from '@/shared/lib/org/document-href';
import type {
  WorkspaceStampRecord,
  WorkspaceTask,
} from '@/entities/journal-entry/api/journal-repository';

/** One thing worth saying now. */
export interface Reminder {
  /** Stable key, and what "already said" is remembered by. */
  readonly id: string;
  /** Which kind of fact it is, so the notice can lead with the right word. */
  readonly kind: 'deadline' | 'appointment';
  /** What the file calls it. */
  readonly title: string;
  /** Where to go and read it. */
  readonly href: string;
  /** The one line the notice adds: how late, how soon. */
  readonly detail: string;
}

/** How soon an appointment is announced, in minutes before it starts. */
export const APPOINTMENT_LEAD_MINUTES = 10;

/** How long after it started an appointment is still worth mentioning. */
export const APPOINTMENT_GRACE_MINUTES = 5;

/** Minutes after local midnight, from a moment. */
const minutesOf = (at: Date): number => at.getHours() * 60 + at.getMinutes();

/** A local day, `YYYY-MM-DD`. */
const dayOf = (at: Date): string => {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

/** Whole days between two local days, positive when `to` is later. */
const daysBetween = (from: string, to: string): number => {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  const start = Date.UTC(fy as number, (fm as number) - 1, fd as number);
  const end = Date.UTC(ty as number, (tm as number) - 1, td as number);
  return Math.round((end - start) / 86_400_000);
};

/** How a deadline reads when its day has come or gone. */
const deadlineDetail = (day: string, today: string): string => {
  const late = daysBetween(day, today);
  if (late === 0) {
    return '今天到期';
  }
  return late === 1 ? '昨天到期' : `逾期 ${late} 天`;
};

/** How an appointment reads when its hour is at hand. */
const appointmentDetail = (minutes: number): string => {
  if (minutes < 0) {
    return '刚刚开始';
  }
  return minutes === 0 ? '现在开始' : `${minutes} 分钟后`;
};

/**
 * What is worth saying at this moment.
 *
 * @param input - The workspace's tasks and today's appointments, and the moment.
 * @returns The reminders, most urgent first; usually none.
 */
export const dueReminders = (input: {
  readonly tasks: readonly WorkspaceTask[];
  readonly stamps: readonly WorkspaceStampRecord[];
  readonly now: Date;
}): readonly Reminder[] => {
  const today = dayOf(input.now);
  const nowMinutes = minutesOf(input.now);
  const reminders: Reminder[] = [];

  for (const task of input.tasks) {
    const deadline = task.task.deadline;
    /*
     * A finished task owes nobody anything, and a `SCHEDULED:` day is a "when I
     * meant to start" — announcing it would make the agenda the meeting planner
     * Org's own manual says it is not (`ADR-0029`).
     */
    if (task.task.done || deadline === null || deadline.day > today) {
      continue;
    }
    reminders.push({
      id: `deadline:${task.kind}:${task.id}:${task.task.lineIndex}`,
      kind: 'deadline',
      title: task.task.text,
      href: documentHref(task.kind, task.id),
      detail: deadlineDetail(deadline.day, today),
    });
  }

  for (const [index, stamp] of input.stamps.entries()) {
    if (stamp.day !== today) {
      continue;
    }
    const until = stamp.startMinutes - nowMinutes;
    if (until > APPOINTMENT_LEAD_MINUTES || until < -APPOINTMENT_GRACE_MINUTES) {
      continue;
    }
    reminders.push({
      id: `appointment:${stamp.kind}:${stamp.id}:${stamp.lineIndex}:${index}`,
      kind: 'appointment',
      title: stamp.title,
      href: documentHref(stamp.kind, stamp.id),
      detail: appointmentDetail(until),
    });
  }

  /*
   * Overdue first, then today's promises, then what is about to start: the order
   * somebody would want them in if they saw all of them, which is the order they
   * will be shown in one at a time.
   */
  const rank = (reminder: Reminder): number => (reminder.kind === 'deadline' ? 0 : 1);
  return reminders.sort((left, right) => rank(left) - rank(right));
};

/**
 * The one reminder to show, given what has already been shown this session.
 *
 * @param reminders - Everything worth saying; see {@link dueReminders}.
 * @param seen - Ids already shown or dismissed since the window opened.
 * @returns The next one, or `null` when there is nothing new to say.
 */
export const nextReminder = (
  reminders: readonly Reminder[],
  seen: ReadonlySet<string>,
): Reminder | null => reminders.find((reminder) => !seen.has(reminder.id)) ?? null;
