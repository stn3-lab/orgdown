/**
 * What an event's outcomes do to the workspace (`ADR-0134`, `ADR-0136`).
 *
 * A plugin proposes and **the application writes** — through
 * `applyPluginResult`, the same rule the manual path uses (`ADR-0150`), so a
 * plugin's proposals are treated the same however it was woken: entries and new
 * files are written directly, its own produced files are refreshed, and a change
 * to anything else is reported rather than applied (`ADR-0036`).
 *
 * One plugin's bad day is not the event's: the loop carries on and the record
 * says what happened.
 */

import type { PluginTriggerOutcome } from '@/shared/api/plugin-bridge';
import type { PluginRunRecord, PluginRunVia, PluginStore } from '../store/plugin-store';
import { applyPluginResult, type PluginOutcomeTarget } from './plugin-outcomes';

/** What applying outcomes needs. */
export interface ApplyDeps {
  readonly store: PluginStore;
  /** The writers and the produced-files memory (`ADR-0036`, `ADR-0150`). */
  readonly outcomes: PluginOutcomeTarget;
  /** Why these plugins ran, for the records. */
  readonly via: PluginRunVia;
  /** When, for the records. */
  readonly at: number;
}

/**
 * Writes what the plugins asked for and remembers what happened.
 *
 * @param outcomes - One answer per plugin that ran.
 * @param deps - The store, the writer, and how to describe the run.
 */
export const applyOutcomes = async (
  outcomes: readonly PluginTriggerOutcome[],
  deps: ApplyDeps,
): Promise<void> => {
  for (const outcome of outcomes) {
    if (outcome.result === undefined) {
      deps.store.record({
        id: outcome.id,
        name: outcome.name,
        via: deps.via,
        at: deps.at,
        error: outcome.error ?? '插件没有回答。',
      });
      continue;
    }

    const applied = await applyPluginResult(outcome.id, outcome.result, deps.outcomes);

    const record: PluginRunRecord = {
      id: outcome.id,
      name: outcome.name,
      via: deps.via,
      at: deps.at,
      result: outcome.result,
      written: applied.written,
      created: applied.created,
      updated: applied.updated,
    };
    deps.store.record(record);
  }
};
