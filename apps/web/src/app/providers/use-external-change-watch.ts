import { useEffect } from 'react';
import type { StoragePort } from '@/shared/lib/storage';
import { announceExternalChange } from '@/shared/lib/workspace/external-change';
import { markWorkspaceChanged } from './use-workspace-repositories';

/**
 * How often the folder is compared when nothing else prompts a check.
 *
 * Fifteen seconds is a compromise: the platform has no change event, every
 * check asks each text file for its stamp, and the two moments that matter most
 * — coming back to the tab and focusing the window — are handled by events
 * rather than by this timer.
 */
export const DEFAULT_WATCH_INTERVAL_MS = 15_000;

/**
 * Notices edits made outside the application (`F-DP-005`).
 *
 * The workspace is plain text, and the whole promise is that other programs can
 * write it: Emacs, a second window, a syncing folder. Those writes bypass every
 * repository here, so the change counter never moves and the views keep showing
 * the file as it was. This compares a fingerprint of the folder and, when it
 * differs, says so — the same counter an in-app write would have moved.
 *
 * A carrier nothing else can touch has no fingerprint and is not watched.
 *
 * @param storage - Workspace carrier.
 * @param intervalMs - How long to wait between checks; see the default.
 */
export const useExternalChangeWatch = (
  storage: StoragePort,
  intervalMs: number = DEFAULT_WATCH_INTERVAL_MS,
): void => {
  useEffect(() => {
    const fingerprint = storage.fingerprint?.bind(storage);
    if (fingerprint === undefined) {
      return;
    }

    let stopped = false;
    let known: string | null = null;
    let isChecking = false;

    const check = async () => {
      // One check at a time: a slow folder must not queue up behind itself.
      if (stopped || isChecking) {
        return;
      }
      isChecking = true;

      try {
        const next = await fingerprint();
        if (stopped) {
          return;
        }
        /*
         * The first reading is the baseline, not a change: without it every
         * launch would announce an update that never happened.
         */
        if (known !== null && next !== null && next !== known) {
          /*
           * Two things, and they are different: the counter makes every view
           * re-read, and the announcement tells the person that the file they
           * were reading is not the file any more (`ADR-0004`). A folder that
           * changes under somebody in silence is the failure this watch exists
           * to prevent, and a silent re-read is indistinguishable from nothing
           * having happened.
           */
          markWorkspaceChanged(storage);
          announceExternalChange();
        }
        known = next;
      } catch {
        // A folder that cannot be read this second is not news: the views keep
        // what they have, and the next check tries again.
      } finally {
        isChecking = false;
      }
    };

    void check();

    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void check();
      }
    }, intervalMs);

    const onFocus = () => void check();
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') {
        void check();
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [storage, intervalMs]);
};
