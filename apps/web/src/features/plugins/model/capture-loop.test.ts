import { describe, expect, it } from 'vitest';
import type { PluginInfo, PluginTriggerOutcome } from '@/shared/api/plugin-bridge';
import type { PluginRunRecord, PluginStore } from '../store/plugin-store';
import type { PluginOutcomeTarget } from './plugin-outcomes';
import { runCaptureLoop } from './capture-loop';

const plugin = (overrides: Partial<PluginInfo> = {}): PluginInfo => ({
  id: 'word-count',
  name: '字数统计',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:read'],
  enabled: true,
  triggers: ['capture'],
  config: {},
  configFile: '.orgdown/plugins/word-count/config.json',
  schedule: null,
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
  readonly asked: { readonly refresh: number; readonly trigger: number };
  readonly entries: readonly { readonly id: string; readonly day: string; readonly content: string }[];
} => {
  const recorded: PluginRunRecord[] = [];
  const entries: { id: string; day: string; content: string }[] = [];
  const asked = { refresh: 0, trigger: 0 };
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
    checkSchedule: async () => ({ value: [] }),
    triggerCapture: async (capture) => {
      asked.trigger += 1;
      entries.push(capture);
      return options.reply ?? { value: [] };
    },
  };
  return { store, recorded, asked, entries };
};

const capture = { id: 'entry-1', day: '2026-09-07', content: '买牛奶' };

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

describe('runCaptureLoop', () => {
  it('asks nothing at all when no plugin asked to be woken', async () => {
    /*
     * Most workspaces have no plugins. A request per capture would be chatter
     * nobody asked for, so the list is read first and the event is not sent when
     * nobody is listening.
     */
    const { store, recorded, asked } = fakeStore({ plugins: [plugin({ triggers: [] })] });

    await runCaptureLoop(capture, { store, outcomes: outcomesWith() });

    expect(asked).toEqual({ refresh: 1, trigger: 0 });
    expect(recorded).toEqual([]);
  });

  it('tells the bridge, and writes the entries the plugins asked for', async () => {
    /*
     * The plugin asks; the application writes (`ADR-0036`). What lands is an
     * ordinary entry through the ordinary writer, and the run records how many
     * of the asked-for entries actually made it.
     */
    const written: string[] = [];
    const { store, recorded, asked, entries } = fakeStore({
      plugins: [plugin({ id: 'tagger', name: '打标' })],
      reply: {
        value: [
          {
            id: 'tagger',
            name: '打标',
            result: { text: '记下了', writes: [], captures: ['#家务 买牛奶', '#家务 取快递'], creates: [] },
          },
        ],
      },
    });

    await runCaptureLoop(capture, {
      store,
      outcomes: outcomesWith({
        write: async (text) => {
          written.push(text);
        },
      }),
      now: () => 1_700_000_000_000,
    });

    expect(asked.trigger).toBe(1);
    // The entry the plugin woke for is what it was told about, day and all.
    expect(entries).toEqual([capture]);
    expect(written).toEqual(['#家务 买牛奶', '#家务 取快递']);
    expect(recorded).toEqual([
      {
        id: 'tagger',
        name: '打标',
        via: 'capture',
        at: 1_700_000_000_000,
        result: { text: '记下了', writes: [], captures: ['#家务 买牛奶', '#家务 取快递'], creates: [] },
        written: 2,
        created: [],
        updated: [],
      },
    ]);
  });

  it('counts a write that failed by not counting it, and carries on', async () => {
    const first: string[] = [];
    const { store, recorded } = fakeStore({
      plugins: [plugin({ id: 'one', name: '第一个' }), plugin({ id: 'two', name: '第二个' })],
      reply: {
        value: [
          { id: 'one', name: '第一个', result: { text: '', writes: [], captures: ['a', 'b'], creates: [] } },
          { id: 'two', name: '第二个', result: { text: '好', writes: [], captures: ['c'], creates: [] } },
        ],
      },
    });

    await runCaptureLoop(capture, {
      store,
      outcomes: outcomesWith({
        write: async (text) => {
          if (text === 'a') {
            throw new Error('the file is not there');
          }
          first.push(text);
        },
      }),
    });

    expect(first).toEqual(['b', 'c']);
    expect(recorded.map((run) => run.written)).toEqual([1, 1]);
  });

  it('records a plugin that failed by name, and the others still run', async () => {
    const { store, recorded } = fakeStore({
      plugins: [plugin({ id: 'broken', name: '坏掉的' }), plugin({ id: 'fine', name: '好的' })],
      reply: {
        value: [
          { id: 'broken', name: '坏掉的', error: '插件「坏掉的」没有正常结束' },
          { id: 'fine', name: '好的', result: { text: '好', writes: [], captures: [], creates: [] } },
        ],
      },
    });

    await runCaptureLoop(capture, { store, outcomes: outcomesWith() });

    expect(recorded).toEqual([
      {
        id: 'broken',
        name: '坏掉的',
        via: 'capture',
        at: expect.any(Number) as unknown as number,
        error: '插件「坏掉的」没有正常结束',
      },
      {
        id: 'fine',
        name: '好的',
        via: 'capture',
        at: expect.any(Number) as unknown as number,
        result: { text: '好', writes: [], captures: [], creates: [] },
        written: 0,
        created: [],
        updated: [],
      },
    ]);
  });

  it('says the event was lost when the bridge is not there', async () => {
    // A plugin was supposed to run and did not. The run list is where somebody
    // would look, so that is where it is said.
    const { store, recorded } = fakeStore({
      plugins: [plugin()],
      reply: { error: 'Failed to fetch（插件需要本机桥接在运行。）' },
    });

    await runCaptureLoop(capture, { store, outcomes: outcomesWith() });

    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.error).toMatch(/桥接/u);
    expect(recorded[0]?.via).toBe('capture');
  });
});
