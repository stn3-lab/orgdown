import { describe, expect, it } from 'vitest';
import type { PluginInfo, PluginTriggerOutcome } from '@/shared/api/plugin-bridge';
import type { PluginRunRecord, PluginStore } from '../store/plugin-store';
import type { PluginOutcomeTarget } from './plugin-outcomes';
import { runScheduleLoop } from './schedule-loop';

const plugin = (overrides: Partial<PluginInfo> = {}): PluginInfo => ({
  id: 'daily',
  name: '每天的',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:read'],
  enabled: true,
  triggers: ['schedule'],
  config: {},
  configFile: '.orgdown/plugins/daily/config.json',
  schedule: 'day',
  lastRun: null,
  // A fixture declares no version requirement and matches (`ADR-0143`).
  engines: null,
  compatible: true,
  ...overrides,
});

/** A store that answers whatever the test says and remembers what it was asked. */
const fakeStore = (options: {
  readonly plugins?: readonly PluginInfo[];
  readonly reply?: { readonly value: readonly PluginTriggerOutcome[] } | { readonly error: string };
}): {
  readonly store: PluginStore;
  readonly recorded: PluginRunRecord[];
  readonly asked: { readonly refresh: number; readonly checks: number };
} => {
  const recorded: PluginRunRecord[] = [];
  const asked = { refresh: 0, checks: 0 };
  const store: PluginStore = {
    subscribe: () => () => undefined,
    getState: () => ({ status: 'ready', plugins: options.plugins ?? [], runs: [], unreadable: [] }),
    refresh: async () => {
      asked.refresh += 1;
    },
    record: (run) => recorded.push(run),
    forget: () => undefined,
    run: async () => ({ value: { text: '', writes: [], captures: [], creates: [] } }),
    setEnabled: async () => ({ value: { plugins: options.plugins ?? [], unreadable: [] } }),
    setConfig: async () => ({ value: { plugins: options.plugins ?? [], unreadable: [] } }),
    uninstall: async () => ({ value: { plugins: options.plugins ?? [], folder: '' } }),
    triggerCapture: async () => ({ value: [] }),
    checkSchedule: async () => {
      asked.checks += 1;
      return options.reply ?? { value: [] };
    },
  };
  return { store, recorded, asked };
};

/**
 * The writers a loop needs, with the produced-files memory kept in a set.
 *
 * `ADR-0150`: a plugin may write again what it produced, so a loop's deps are one
 * object — the writers and what the workspace remembers about ownership.
 *
 * @param overrides - The parts this test cares about.
 * @returns The target to hand the loop.
 */
const outcomesWith = (
  overrides: Partial<PluginOutcomeTarget> = {},
  produced: readonly string[] = [],
): PluginOutcomeTarget => ({
  write: async () => undefined,
  create: async () => undefined,
  update: async () => undefined,
  readProduced: async () => produced,
  rememberProduced: async () => undefined,
  ...overrides,
});

describe('runScheduleLoop', () => {
  it('asks nothing at all when no plugin declared a schedule', async () => {
    /*
     * Most workspaces have no plugins, and a check per five minutes for a
     * question whose answer cannot have changed is chatter nobody asked for.
     */
    const { store, recorded, asked } = fakeStore({ plugins: [plugin({ triggers: ['capture'] })] });

    expect(await runScheduleLoop({ store, outcomes: outcomesWith() })).toBe(0);

    expect(asked).toEqual({ refresh: 1, checks: 0 });
    expect(recorded).toEqual([]);
  });

  it('asks when one did, and applies what came back', async () => {
    /*
     * The bridge owns the clock and the last-run markers (`ADR-0136` §3), so the
     * application's part is one event and then the ordinary rule: the entries a
     * plugin asked for are written by the application, and the run is recorded
     * as one nobody asked for.
     */
    const written: string[] = [];
    const { store, recorded, asked } = fakeStore({
      plugins: [plugin()],
      reply: {
        value: [
          {
            id: 'daily',
            name: '每天的',
            result: { text: '今天也跑过了', writes: [], captures: ['- [ ] 看看今天'], creates: [] },
          },
        ],
      },
    });

    const ran = await runScheduleLoop({
      store,
      outcomes: outcomesWith({
        write: async (text) => {
          written.push(text);
        },
      }),
      now: () => 42,
    });

    expect(asked.checks).toBe(1);
    expect(ran).toBe(1);
    expect(written).toEqual(['- [ ] 看看今天']);
    expect(recorded).toEqual([
      {
        id: 'daily',
        name: '每天的',
        via: 'schedule',
        at: 42,
        result: { text: '今天也跑过了', writes: [], captures: ['- [ ] 看看今天'], creates: [] },
        written: 1,
        created: [],
        updated: [],
      },
    ]);
  });

  it('is silent when the bridge does not answer', async () => {
    /*
     * Nothing was due and nothing was lost: recording "插件服务没有回答" on every
     * check would fill the run list with the state of a service rather than with
     * anything a plugin did.
     */
    const { store, recorded } = fakeStore({
      plugins: [plugin()],
      reply: { error: 'Failed to fetch（插件需要本机桥接在运行。）' },
    });

    expect(await runScheduleLoop({ store, outcomes: outcomesWith() })).toBe(0);

    expect(recorded).toEqual([]);
  });
});
