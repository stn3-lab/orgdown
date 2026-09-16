/**
 * The user's "not relevant" verdicts, for the surfaces that offer suggestions
 * (`F-IA-005` AC7/AC8, `ADR-0074`).
 *
 * Read once when the page opens and written when the user says no. The list
 * lives in `.orgdown/ai/feedback.json`, which means two windows writing at the
 * same time end with the last writer's list — the same rule the rest of the
 * workspace follows for a file two programs can open (`ADR-0004`), and the
 * stakes here are a suggestion that comes back.
 */

import { useEffect, useMemo, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { StoragePort } from '@/shared/lib/storage';
import { rejectedKeysOf, type SuggestionKey, type SuggestionRejection } from '../model/feedback';
import { readRejections, writeRejections } from '../model/feedback-store';

/** One thing the user said no to, kept in memory so a message can name it. */
export interface Rejection {
  readonly key: SuggestionKey;
  /** What the row said, so the undo line can name something that is gone. */
  readonly label: string;
}

/** What every suggestion surface needs to honour the verdicts. */
export interface SuggestionFeedback {
  /** Keys already said no to, for filtering a candidate list. */
  readonly rejected: ReadonlySet<string>;
  /** The most recent rejection, for the section it happened in. */
  readonly last: Rejection | null;
  /** Says no to one suggestion. */
  readonly reject: (key: SuggestionKey, label: string) => void;
  /** Takes the most recent one back. */
  readonly undo: () => void;
}

/**
 * Loads the verdicts and keeps them in step with the file.
 *
 * @param storage - Workspace carrier.
 * @returns The rejected keys, the last verdict, and the two actions.
 */
export const useSuggestionFeedback = (storage: StoragePort): SuggestionFeedback => {
  const [rejections, setRejections] = useState<readonly SuggestionRejection[]>([]);
  const [last, setLast] = useState<Rejection | null>(null);

  useEffect(() => {
    let live = true;
    void readRejections(storage).then((stored) => {
      if (live) {
        setRejections(stored);
      }
    });
    return () => {
      live = false;
    };
  }, [storage]);

  const reject = useMemoizedFn((key: SuggestionKey, label: string): void => {
    const next = [...rejections, { ...key, day: toLocalDay(new Date()) }];
    setRejections(next);
    setLast({ key, label });
    void writeRejections(storage, next);
  });

  const undo = useMemoizedFn((): void => {
    const next = rejections.slice(0, -1);
    setRejections(next);
    setLast(null);
    void writeRejections(storage, next);
  });

  const rejected = useMemo(() => rejectedKeysOf(rejections), [rejections]);

  return useMemo(() => ({ rejected, last, reject, undo }), [rejected, last, reject, undo]);
};
