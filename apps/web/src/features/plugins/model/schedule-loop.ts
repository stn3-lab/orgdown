/**
 * Asking whether anybody's cadence has come round (`ADR-0136`).
 *
 * The application only knows that **it is worth asking** — it is open, and a
 * day may have turned over since the last check. The bridge owns the clock and
 * the last-run markers (`§3`), so this posts one event and applies whatever
 * comes back; an empty answer is the normal one.
 *
 * The check is skipped entirely when no enabled plugin declares a schedule,
 * which is every workspace that has no plugins — the same "ask nothing when
 * nobody is listening" rule the capture loop follows.
 */

import type { PluginStore } from '../store/plugin-store';
import { applyOutcomes } from './apply-outcomes';
import type { PluginOutcomeTarget } from './plugin-outcomes';
import { wakesOn } from './plugin-runs';

/** What the check needs, so a test can hand it fakes. */
export interface ScheduleLoopDeps {
  readonly store: PluginStore;
  /** The writers and the produced-files memory (`ADR-0036`, `ADR-0150`). */
  readonly outcomes: PluginOutcomeTarget;
  /** Clock, for the run records. */
  readonly now?: () => number;
}

/**
 * Whether a check is already in flight.
 *
 * A React effect can run twice for one mount (development, and StrictMode on
 * purpose), and a window that keeps asking is not a reason to ask twice at once:
 * the checks would race, both would see the same last-run marker, and the plugin
 * would have two turns in a day. The host claims the turn before running it, so
 * the race is already harmless there; this keeps the application from making the
 * pointless request at all.
 */
let checking = false;

/**
 * Asks the bridge whose cadence has come round, and applies the answers.
 *
 * @param deps - The store and the writer.
 * @returns How many plugins ran, so a caller can decide whether to say anything.
 */
export const runScheduleLoop = async (deps: ScheduleLoopDeps): Promise<number> => {
  if (checking) {
    return 0;
  }
  checking = true;
  try {
    return await check(deps);
  } finally {
    checking = false;
  }
};

/** One check, once the caller knows no other is in flight. */
const check = async (deps: ScheduleLoopDeps): Promise<number> => {
  await deps.store.refresh();
  const { plugins } = deps.store.getState();
  if (!plugins.some((plugin) => wakesOn(plugin, 'schedule'))) {
    return 0;
  }

  const reply = await deps.store.checkSchedule();
  if ('error' in reply) {
    /*
     * A check the bridge did not answer is not a plugin failing — nothing was
     * due and nothing was lost — so it is **not** recorded as a run: the point
     * of the record is "what did a plugin do", and a not-listening bridge would
     * otherwise fill the list with noise on every check.
     */
    return 0;
  }

  await applyOutcomes(reply.value, {
    store: deps.store,
    outcomes: deps.outcomes,
    via: 'schedule',
    at: (deps.now ?? Date.now)(),
  });
  return reply.value.length;
};
