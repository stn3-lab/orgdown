import { createContext, useContext, useEffect, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import {
  addToMyDay,
  emptyMyDay,
  MY_DAY_FILE,
  parseMyDay,
  pruneMyDay,
  removeFromMyDay,
  serializeMyDay,
  type MyDay,
} from '../model/my-day';

/** Today's list, and the three things the user can do to it. */
export interface MyDayState {
  /** Keys of the tasks on today's list. */
  readonly keys: readonly string[];
  /** Whether the saved list has been read yet. */
  readonly isReady: boolean;
  /** Puts a task on today's list. */
  readonly add: (key: string) => void;
  /** Takes a task off it. */
  readonly remove: (key: string) => void;
  /** Forgets keys whose task no longer exists. */
  readonly prune: (available: ReadonlySet<string>) => void;
}

/**
 * Owns "My Day" (`F-TPM-001`).
 *
 * The list is per-day and stored beside the workspace, so it follows the notes
 * to another machine but never pretends yesterday's plan is today's. Changes are
 * applied to the screen first and written after: a checkbox that waits for a
 * file write feels broken, and the file is a convenience rather than the truth.
 *
 * @param enabled - Whether this instance reads and writes the file. A second
 *   instance behind the provider stays inert rather than doing the same work
 *   twice.
 * @returns The list and its actions.
 */
export const useOwnedMyDay = (enabled: boolean): MyDayState => {
  const { storage } = useWorkspace();
  const today = toLocalDay(new Date());
  const [myDay, setMyDay] = useState<MyDay>(() => emptyMyDay(today));
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;

    void (async () => {
      const text = await storage.readText(MY_DAY_FILE).catch(() => null);
      if (!cancelled) {
        setMyDay(parseMyDay(text, today));
        setIsReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, storage, today]);

  const persist = useMemoizedFn((next: MyDay) => {
    setMyDay(next);
    void storage.writeText(MY_DAY_FILE, serializeMyDay(next)).catch(() => undefined);
  });

  const add = useMemoizedFn((key: string) => {
    persist(addToMyDay(myDay, key));
  });

  const remove = useMemoizedFn((key: string) => {
    persist(removeFromMyDay(myDay, key));
  });

  const prune = useMemoizedFn((available: ReadonlySet<string>) => {
    const next = pruneMyDay(myDay, available);
    // Only write when something was actually dropped, or the effect that calls
    // this would write on every render.
    if (next.keys.length !== myDay.keys.length) {
      persist(next);
    }
  });

  return { keys: myDay.keys, isReady, add, remove, prune };
};

export const MyDayContext = createContext<MyDayState | null>(null);

/**
 * Reads today's list.
 *
 * The list is shown in two places at once — the rail counts it, the task rows
 * change it — so both have to read one value rather than one file each. Inside
 * the application this is the provider's copy (`MyDayProvider`). Standing alone
 * — a page rendered on its own, a story — it owns the list itself, so a
 * component never has to be wrapped before it can be shown.
 *
 * @returns The list and its actions.
 */
export const useMyDay = (): MyDayState => {
  const shared = useContext(MyDayContext);
  const owned = useOwnedMyDay(shared === null);

  return shared ?? owned;
};

/**
 * Reads only the keys on today's list.
 *
 * A navigation rail needs the keys to count a list, not the actions that change
 * it. This read does not own a second copy of the file when it stands outside
 * the provider: an unowned surface correctly reports no chosen tasks instead of
 * starting a competing read and write loop.
 *
 * @returns Today's chosen task keys, or an empty list outside the provider.
 */
export const useMyDayKeys = (): readonly string[] =>
  useContext(MyDayContext)?.keys ?? [];
