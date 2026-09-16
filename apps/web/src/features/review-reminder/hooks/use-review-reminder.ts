/**
 * Watching for the moment a workspace asked to be reminded (`F-LR-003`).
 *
 * A minute is the right resolution for a habit measured in days: the rule is
 * "from this hour onward", and nothing about a weekly review changes between two
 * seconds. What was already said is remembered in memory for this session, which
 * is the honest place for it — being reminded is not a fact about the notes
 * (`ADR-0002`) — and, since `ADR-0165`, also **beside the workspace**
 * (`.orgdown/reminders.json`) so a window opened twice in one evening asks once —
 * and an evening nobody was there for is mentioned once, on the next look.
 */

import { useEffect, useRef, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  useJournalRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import {
  completedTaskNudge,
  type CompletedTaskNudge,
} from '@/features/review/model/completed-task-review';
import { reviewNudge, type ReviewNudge } from '../model/review-reminder';
import { readReminderMemory, rememberReminderShown } from '../model/reminder-memory';

/** How often the schedule is looked at. */
export const REVIEW_CHECK_INTERVAL_MS = 60_000;

/** The nudge worth showing, and how to be done with it. */
export interface ReviewReminder {
  /**
   * What to show, or `null` when there is nothing to say.
   *
   * Two reasons reach this corner: the schedule the workspace set, and a task
   * that has had a week to settle (`F-LR-003` US3.2). Both are the same sentence
   * — "look back at this" — so they share one notice, and the settled task goes
   * first because it is about something specific.
   */
  readonly nudge: ReviewNudge | CompletedTaskNudge | null;
  /** Says "I have seen it", for the rest of this session. */
  readonly dismiss: () => void;
}

/**
 * Watches for the review this workspace asked for.
 *
 * @returns The nudge to show, if any.
 */
export const useReviewReminder = (): ReviewReminder => {
  const { settings, status, storage } = useWorkspace();
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const schedule = settings.reviewReminder ?? null;

  const [nudge, setNudge] = useState<ReviewNudge | CompletedTaskNudge | null>(null);
  /** Completed-task nudges already said out loud, for as long as this window is open. */
  const seen = useRef<Set<string>>(new Set());
  /**
   * What is on screen right now.
   *
   * The state is what React draws; this is what the next tick reads, because a
   * nudge must be chosen once — reading `nudge` inside an updater would put the
   * choice (and the remembering that comes with it) inside a function React is
   * allowed to call twice.
   */
  const showing = useRef<ReviewNudge | CompletedTaskNudge | null>(null);
  /**
   * The review occurrence last offered, as the workspace remembers it
   * (`ADR-0165`), and `undefined` until the file has been read — a `null` here
   * would mean "never reminded", which is a different answer from "not read
   * yet".
   */
  const asked = useRef<string | null | undefined>(undefined);

  const dismiss = useMemoizedFn(() => {
    if (showing.current !== null) {
      seen.current.add(showing.current.id);
    }
    showing.current = null;
    setNudge(null);
  });

  useEffect(() => {
    /*
     * Off unless the workspace asked for review reminders at all. One switch for
     * both reasons: somebody who turned reminders off did not mean "except for
     * the ones about work I finished".
     */
    if (status === 'resolving' || schedule === null) {
      setNudge(null);
      return;
    }

    let stopped = false;
    /*
     * What the workspace remembers is read **before** anything is offered: the
     * question "have I said this already" is answered by the file, not by how
     * long this window happens to have been open.
     */
    const remember = (occurrence: string): void => {
      asked.current = occurrence;
      void rememberReminderShown(storage, 'review', occurrence).catch(() => undefined);
    };

    const look = async (): Promise<void> => {
      const now = new Date();
      try {
        asked.current ??= (await readReminderMemory(storage)).review ?? null;
        if (stopped) {
          return;
        }
        const tasks = await repository.tasks();
        if (stopped) {
          return;
        }
        const settled = completedTaskNudge(
          tasks.done.map((found) => ({
            kind: found.kind,
            id: found.id,
            label: found.label,
            text: found.task.text,
            // A task the file never stamped has no day, and the rule skips it.
            closedDay: found.task.closed?.day ?? '',
          })),
          { today: toLocalDay(now), seen: seen.current },
        );
        const due = reviewNudge(schedule, now, asked.current ?? null);
        /*
         * One notice at a time, and the settled task goes first because it is
         * about something specific. The review is only **remembered as asked**
         * when it is the one that reached the corner: recording it while a task
         * nudge was on screen would swallow it for good (`ADR-0165`).
         */
        if (showing.current === null) {
          const next = settled ?? due;
          if (next !== null && next === due) {
            remember(due.id);
          }
          showing.current = next;
          setNudge(next);
        }
      } catch {
        // A workspace being resolved, or a carrier that went away: a nudge is
        // not worth an error message of its own.
        if (showing.current === null) {
          const due = reviewNudge(schedule, new Date(), asked.current ?? null);
          if (due !== null) {
            remember(due.id);
            showing.current = due;
            setNudge(due);
          }
        }
      }
    };

    void look();
    const timer = window.setInterval(() => void look(), REVIEW_CHECK_INTERVAL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [repository, revision, schedule, status, storage]);

  return { nudge, dismiss };
};
