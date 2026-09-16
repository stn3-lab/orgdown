/**
 * Watching the agenda while the window is open (`F-TPM-001`, `ADR-0042`).
 *
 * A reminder is about *now*, so this looks at what is due every minute and reads
 * it out of the files: nothing about a notice is stored, and closing the window
 * forgets what was said — which is the honest behaviour for something whose
 * whole subject is the present moment (`ADR-0002`).
 *
 * The workspace setting turns it off, and turning it off is a real answer rather
 * than a mute: a product that cannot be told to stop reminding is one people
 * stop keeping promises in.
 */

import { useEffect, useRef, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  useJournalRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { dueReminders, nextReminder, type Reminder } from '../model/reminders';

/**
 * How often the agenda is looked at.
 *
 * A minute: the rules are about hours and days, and a promise does not become
 * due between two seconds.
 */
export const REMINDER_INTERVAL_MS = 60_000;

/** The reminder worth showing, and how to be done with it. */
export interface AgendaReminders {
  /** What to show, or `null` when there is nothing to say. */
  readonly reminder: Reminder | null;
  /** Says "I have seen it", for the rest of this session. */
  readonly dismiss: () => void;
}

/**
 * Watches for what is due now.
 *
 * @returns The reminder to show, if any.
 */
export const useAgendaReminders = (): AgendaReminders => {
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const { settings, status } = useWorkspace();
  const enabled = settings.remindDueItems !== false;

  const [reminder, setReminder] = useState<Reminder | null>(null);
  /** Ids already said out loud, for as long as this window is open. */
  const seen = useRef<Set<string>>(new Set());

  const dismiss = useMemoizedFn(() => {
    setReminder((current) => {
      if (current !== null) {
        seen.current.add(current.id);
      }
      return null;
    });
  });

  useEffect(() => {
    if (!enabled || status === 'resolving') {
      setReminder(null);
      return;
    }

    let stopped = false;
    const look = async (): Promise<void> => {
      const now = new Date();
      const day = toLocalDay(now);
      try {
        const [tasks, stamps] = await Promise.all([
          repository.tasks(),
          repository.calendarStamps({ from: day, to: day }),
        ]);
        if (stopped) {
          return;
        }
        const due = dueReminders({
          tasks: [...tasks.open, ...tasks.done],
          stamps,
          now,
        });
        setReminder((current) => {
          // Something already on screen stays until it is acknowledged, so a
          // notice does not flicker between two promises.
          if (current !== null) {
            return current;
          }
          return nextReminder(due, seen.current);
        });
      } catch {
        // A workspace being resolved, or a carrier that went away: a reminder is
        // not worth an error message of its own.
      }
    };

    void look();
    const timer = window.setInterval(() => void look(), REMINDER_INTERVAL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [enabled, repository, revision, status]);

  return { reminder, dismiss };
};
