/**
 * What happens after an entry lands (`F-DP-003`, `ADR-0134`).
 *
 * The application is what knows a capture happened — it wrote it — so the
 * application is what tells the bridge, and the host answers with what each
 * plugin that asked for one produced. Then comes the part that is ours:
 *
 * * **an entry a plugin asks for is written by the application**, through the
 *   ordinary journal writer, so it is one `Cmd+Z` and the plugin never touches a
 *   file (`ADR-0036`);
 * * **a change a plugin asks for is not written at all** — it is reported, with
 *   the path it named, because changing what somebody already wrote is exactly
 *   the thing that needs a person to say yes (`ADR-0026`);
 * * **entries written this way do not wake the plugins again** (`quiet`), or one
 *   plugin that always proposes a capture would keep the loop running forever.
 *
 * Nothing here shows anything. A capture-triggered run is the quiet kind: the
 * entry is in the timeline where entries live, and the runs are listed in the
 * settings. Only a run the user asked for speaks up (`PluginRunNotice`).
 */

import type { PluginCaptureEvent } from '@/shared/api/plugin-bridge';
import type { PluginStore } from '../store/plugin-store';
import { applyOutcomes } from './apply-outcomes';
import type { PluginOutcomeTarget } from './plugin-outcomes';
import { captureWatchers } from './plugin-runs';

/** Everything the loop needs, so a test can hand it fakes. */
export interface CaptureLoopDeps {
  readonly store: PluginStore;
  /**
   * The writers and the produced-files memory (`ADR-0036`, `ADR-0150`).
   *
   * The entry writer must not itself wake the plugins: the loop is already the
   * answer to "a capture happened", and a write that re-entered it would be a
   * loop.
   */
  readonly outcomes: PluginOutcomeTarget;
  /** Clock, for the run records. */
  readonly now?: () => number;
}

/**
 * Tells the plugins about a new entry, and applies what they ask for.
 *
 * @param capture - The entry that just landed.
 * @param deps - The store, the writer, and a clock.
 * @returns Nothing; the outcomes are recorded in the store.
 */
export const runCaptureLoop = async (
  capture: PluginCaptureEvent,
  deps: CaptureLoopDeps,
): Promise<void> => {
  const at = (deps.now ?? Date.now)();

  /*
   * The list is read before anything is sent, so a workspace with no plugins
   * makes no request at all — which is every capture, for the great majority of
   * people — and a bridge that is not running is remembered as "not answering"
   * rather than being asked once per entry.
   */
  await deps.store.refresh();
  if (captureWatchers(deps.store.getState().plugins).length === 0) {
    return;
  }

  const reply = await deps.store.triggerCapture(capture);
  if ('error' in reply) {
    /*
     * The event is lost, and saying so is the honest half: a plugin that was
     * supposed to run did not, and the run list is where a person would look.
     */
    deps.store.record({
      id: '—',
      name: '插件服务',
      via: 'capture',
      at,
      error: reply.error,
    });
    return;
  }

  await applyOutcomes(reply.value, {
    store: deps.store,
    outcomes: deps.outcomes,
    via: 'capture',
    at,
  });
};
