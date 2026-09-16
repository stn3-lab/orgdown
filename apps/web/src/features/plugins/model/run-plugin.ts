/**
 * Running one plugin the way the user asked for it (`F-DP-003`, `ADR-0134`).
 *
 * The same three steps for the 运行 button and for a command in the palette,
 * because they are the same act: ask the bridge, write what the plugin asked
 * for through the application's own writer, and remember what happened so a
 * surface can say it.
 *
 * A plugin does not write (`ADR-0036`); what it asks for is applied by
 * `applyPluginResult` (`ADR-0150`), which is also what the event path uses — the
 * writer handed in there is the undecorated one, so an entry written on a
 * plugin's behalf does not wake the capture triggers either: a plugin's proposal
 * is not an event.
 */

import type { PluginInfo } from '@/shared/api/plugin-bridge';
import { applyPluginResult, type PluginOutcomeTarget } from './plugin-outcomes';
import type { PluginRunRecord, PluginRunVia, PluginStore } from '../store/plugin-store';

/** What a run needs from the application. */
export interface RunDeps {
  readonly store: PluginStore;
  /** The writers and the produced-files memory (`ADR-0036`, `ADR-0150`). */
  readonly outcomes: PluginOutcomeTarget;
  /** Clock, for the run record. */
  readonly now?: () => number;
}

/** What to run the plugin over, when it is the kind that reads. */
export interface RunInput {
  /** Workspace-relative path, for a plugin that declared `workspace:read`. */
  readonly path?: string | undefined;
}

/**
 * Applies what a plugin asked for, and answers with the record.
 *
 * @param plugin - The plugin.
 * @param via - Why it ran: the user pressed a button, or ran a command.
 * @param input - The file to run it over, when there is one.
 * @param deps - The store and the writer.
 * @returns What to remember about the run.
 */
export const runPluginNow = async (
  plugin: PluginInfo,
  via: PluginRunVia,
  input: RunInput,
  deps: RunDeps,
): Promise<PluginRunRecord> => {
  const at = (deps.now ?? Date.now)();
  const reply = await deps.store.run(plugin.id, input.path);

  if ('error' in reply) {
    const failed: PluginRunRecord = { id: plugin.id, name: plugin.name, via, at, error: reply.error };
    deps.store.record(failed);
    return failed;
  }

  const applied = await applyPluginResult(plugin.id, reply.value, deps.outcomes);
  const record: PluginRunRecord = {
    id: plugin.id,
    name: plugin.name,
    via,
    at,
    result: reply.value,
    written: applied.written,
    created: applied.created,
    updated: applied.updated,
  };
  deps.store.record(record);
  return record;
};
