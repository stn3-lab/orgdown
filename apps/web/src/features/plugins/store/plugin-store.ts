/**
 * What is installed, and what just ran (`F-DP-003`, `ADR-0134`).
 *
 * One small store, because three surfaces read it and they are all about the
 * same facts: the settings list what is installed, the palette lists what offers
 * a command, and the capture loop asks who wants to be woken. The rules that
 * turn those facts into behaviour live in `model/plugin-runs.ts`; this file only
 * holds the facts and the one call that changes them.
 *
 * It is deliberately not a React context. The capture loop runs from a
 * repository, not from a component, so it needs the list *now* rather than on
 * the next render — and a bridge that is not running has to read as "we do not
 * know", not as an empty workspace with no plugins (`PluginStoreState.status`).
 */

import { useSyncExternalStore } from 'react';
import {
  createPluginBridge,
  type PluginBridge,
  type PluginCaptureEvent,
  type PluginConfigValue,
  type PluginInfo,
  type PluginRunResult,
  type PluginTriggerOutcome,
  type UnreadablePlugin,
  type PluginListing,
  type PluginReply,
} from '@/shared/api/plugin-bridge';
import { clientEnv } from '@/shared/config/env';

/** How many runs are remembered, for the settings list. */
const RUN_LIMIT = 5;

/** Why a plugin ran, which is also how loudly its answer should be shown. */
export type PluginRunVia = 'capture' | 'manual' | 'command' | 'schedule';

/** One run, as the settings and the notice read it. */
export interface PluginRunRecord {
  readonly id: string;
  readonly name: string;
  readonly via: PluginRunVia;
  /** When it finished, so a notice knows whether it has been seen. */
  readonly at: number;
  /** What it produced, when it ran. */
  readonly result?: PluginRunResult;
  /** Why it did not, when it did not. */
  readonly error?: string;
  /**
   * How many entries the application wrote on its behalf.
   *
   * A plugin asks; the application writes (`ADR-0036`). Saying how many landed
   * is the difference between "它请求写入时间线：2 条" and what actually happened.
   */
  readonly written?: number;
  /**
   * The files the application created on its behalf (`ADR-0140`), by path.
   *
   * Reported separately from `written` because the two are different things the
   * user may care about differently: an entry joined the timeline, or a file
   * appeared in the workspace. The **paths** rather than a count because a
   * plugin may ask for the same path as both a creation and a write
   * (`ADR-0150`), and a surface has to be able to say which of those happened
   * without saying both.
   */
  readonly created?: readonly string[];
  /**
   * The plugin's **own** files this run refreshed (`ADR-0150`), by path.
   *
   * A plugin may write again what it produced, and the application does it — so
   * a run's answer has three kinds of writing to tell apart: an entry it asked
   * for (written), a new file (created), and a file of its own that changed
   * (updated). Everything else it asked to change is *not* in this list, and the
   * sentence that reports it is the one that says so.
   */
  readonly updated?: readonly string[];
}

/** Everything the application knows about plugins right now. */
export interface PluginStoreState {
  /**
   * Whether the list is known.
   *
   * `unavailable` is the bridge not answering — which is the normal state in a
   * browser tab, and the reason nothing here throws.
   */
  readonly status: 'unknown' | 'ready' | 'unavailable';
  readonly plugins: readonly PluginInfo[];
  /**
   * Folders in `.orgdown/plugins/` the host could not read (`ADR-0193`).
   *
   * Kept beside the plugins rather than inside them, because these have no
   * name, no permissions and nothing to switch — what they have is a reason,
   * and the settings row is where somebody who just copied one in will look.
   */
  readonly unreadable: readonly UnreadablePlugin[];
  /** Runs, newest first, capped at {@link RUN_LIMIT}. */
  readonly runs: readonly PluginRunRecord[];
}

/** The store's surface, small enough to fake in a test. */
export interface PluginStore {
  readonly subscribe: (listener: () => void) => () => void;
  readonly getState: () => PluginStoreState;
  /** Reads the list once; a later call reuses it unless `force` is set. */
  readonly refresh: (options?: { readonly force?: boolean }) => Promise<void>;
  /** Remembers one run. */
  readonly record: (run: PluginRunRecord) => void;
  /**
   * Forgets everything: the list **and** this session's runs.
   *
   * For "the workspace is gone", not for "ask again" — a plain
   * {@link PluginStore.refresh} replaces the list and keeps the runs, because
   * what a plugin did earlier in this sitting is still true (`ADR-0136` §6).
   */
  readonly forget: () => void;
  /** Runs one plugin over a workspace file, when it wants one. */
  readonly run: (
    id: string,
    path?: string | undefined,
  ) => Promise<PluginReply<PluginRunResult>>;
  /**
   * Turns one on or off, and answers with the list as it stands afterwards
   * (`ADR-0065`). Enabling is the user's decision about trust; this is how the
   * application makes it.
   */
  readonly setEnabled: (
    id: string,
    enabled: boolean,
  ) => Promise<PluginReply<PluginListing>>;
  /** Writes one plugin's configuration, and answers with the list afterwards. */
  readonly setConfig: (
    id: string,
    config: Readonly<Record<string, PluginConfigValue>>,
  ) => Promise<PluginReply<PluginListing>>;
  /**
   * Takes one off the list, and answers with the list and where the program
   * still is (`ADR-0125` §5.5).
   */
  readonly uninstall: (
    id: string,
  ) => Promise<PluginReply<PluginListing & { readonly folder: string }>>;
  /** Tells the bridge an event happened, and answers with who woke. */
  readonly triggerCapture: (
    capture: PluginCaptureEvent,
  ) => Promise<PluginReply<readonly PluginTriggerOutcome[]>>;
  /** Asks the bridge whose cadence has come round (`ADR-0136`). */
  readonly checkSchedule: () => Promise<PluginReply<readonly PluginTriggerOutcome[]>>;
}

/**
 * Builds the store.
 *
 * @param bridge - Where the facts come from.
 * @returns The store.
 */
export const createPluginStore = (bridge: PluginBridge): PluginStore => {
  const listeners = new Set<() => void>();
  let state: PluginStoreState = { status: 'unknown', plugins: [], unreadable: [], runs: [] };
  /** A read already in flight, so a burst of captures asks once. */
  let reading: Promise<void> | null = null;

  const announce = (next: PluginStoreState): void => {
    state = next;
    for (const listener of listeners) {
      listener();
    }
  };

  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    getState: () => state,

    refresh: async ({ force = false } = {}) => {
      /*
       * Once the list is known, reading it again is somebody's deliberate act
       * (`force`): the shell mounting, the settings opening, the folder changing.
       * A bridge that did not answer stays "did not answer" rather than being
       * asked again after every capture — one failed request per entry is exactly
       * the chatter the check before the request exists to avoid.
       */
      if (!force && state.status !== 'unknown') {
        return;
      }
      reading ??= (async () => {
        const reply = await bridge.list();
        announce(
          'error' in reply
            ? { ...state, status: 'unavailable', plugins: [], unreadable: [] }
            : {
                ...state,
                status: 'ready',
                plugins: reply.value.plugins,
                unreadable: reply.value.unreadable ?? [],
              },
        );
      })().finally(() => {
        reading = null;
      });
      await reading;
    },

    record: (run) => {
      announce({ ...state, runs: [run, ...state.runs].slice(0, RUN_LIMIT) });
    },

    forget: () => {
      announce({ status: 'unknown', plugins: [], unreadable: [], runs: [] });
    },

    run: (id, path) => bridge.run(id, path),

    setEnabled: async (id, enabled) => {
      const reply = await bridge.setEnabled(id, enabled);
      if (!('error' in reply)) {
        announce({
          ...state,
          status: 'ready',
          plugins: reply.value.plugins,
          unreadable: reply.value.unreadable ?? [],
        });
      }
      return reply;
    },

    setConfig: async (id, config) => {
      const reply = await bridge.setConfig(id, config);
      if (!('error' in reply)) {
        announce({
          ...state,
          status: 'ready',
          plugins: reply.value.plugins,
          unreadable: reply.value.unreadable ?? [],
        });
      }
      return reply;
    },

    uninstall: async (id) => {
      const reply = await bridge.uninstall(id);
      if (!('error' in reply)) {
        announce({
          ...state,
          status: 'ready',
          plugins: reply.value.plugins,
          unreadable: reply.value.unreadable ?? [],
        });
      }
      return reply;
    },

    triggerCapture: (capture) => bridge.triggerCapture(capture),

    checkSchedule: () => bridge.checkSchedule(),
  };
};

/**
 * The application's own store.
 *
 * Behind `clientEnv.apiBaseUrl` like every other bridge call, so the same page
 * works in development (the Vite proxy) and in the desktop shell (its own
 * service on loopback).
 */
export const appPluginStore = createPluginStore(createPluginBridge(clientEnv.apiBaseUrl));

/**
 * Reads the store from a component.
 *
 * @returns The state, re-rendering when the list or the runs change.
 */
export const usePluginStore = (): PluginStoreState =>
  useSyncExternalStore(appPluginStore.subscribe, appPluginStore.getState);
