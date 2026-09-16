import { describe, expect, it } from 'vitest';
import type { PluginBridge, PluginInfo } from '@/shared/api/plugin-bridge';
import { createPluginStore, type PluginRunRecord } from './plugin-store';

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

/** A bridge that answers what the test says, and counts what it was asked. */
const fakeBridge = (options: {
  readonly plugins?: readonly PluginInfo[];
  readonly unreadable?: readonly { readonly folder: string; readonly error: string }[];
  readonly listError?: string;
}): { readonly bridge: PluginBridge; readonly calls: { list: number; enable: number } } => {
  const calls = { list: 0, enable: 0 };
  const bridge: PluginBridge = {
    list: async () => {
      calls.list += 1;
      return options.listError === undefined
        ? {
            value: {
              plugins: options.plugins ?? [],
              unreadable: options.unreadable ?? [],
            },
          }
        : { error: options.listError };
    },
    setEnabled: async (_id, enabled) => {
      calls.enable += 1;
      return { value: { plugins: [plugin({ enabled })], unreadable: [] } };
    },
    setConfig: async () => ({ value: { plugins: [plugin()], unreadable: [] } }),
    uninstall: async (id) => ({ value: { plugins: [plugin({ id, enabled: false })], unreadable: [], folder: `.orgdown/plugins/${id}` } }),
    run: async () => ({ value: { text: '好', writes: [], captures: [], creates: [] } }),
    importFile: async () => ({ value: { text: '', writes: [], captures: [], creates: [] } }),
    triggerCapture: async () => ({ value: [] }),
    checkSchedule: async () => ({ value: [] }),
  };
  return { bridge, calls };
};

const run = (at: number): PluginRunRecord => ({
  id: 'word-count',
  name: '字数统计',
  via: 'capture',
  at,
});

describe('createPluginStore', () => {
  it('keeps the folders the host could not read', async () => {
    /*
     * The list is what every surface reads, so the reason a folder is not a
     * plugin has to survive the trip (`ADR-0193`): the settings are where
     * somebody who copied one in looks, and a list that dropped the sentence
     * would leave them where they started.
     */
    const { bridge } = fakeBridge({
      plugins: [plugin()],
      unreadable: [{ folder: 'half-written', error: '声明了 capture 就要同时声明 workspace:read。' }],
    });

    const store = createPluginStore(bridge);
    await store.refresh();

    expect(store.getState().unreadable).toEqual([
      { folder: 'half-written', error: '声明了 capture 就要同时声明 workspace:read。' },
    ]);
  });

  it('reads the list once, and again only when asked to', async () => {
    /*
     * A capture fires a check on every entry the user writes, so the list is
     * read once and remembered — and an explicit `force` is what the shell, the
     * settings and a folder change use to ask again.
     */
    const { bridge, calls } = fakeBridge({ plugins: [plugin()] });
    const store = createPluginStore(bridge);

    await store.refresh();
    await store.refresh();
    expect(calls.list).toBe(1);
    expect(store.getState().status).toBe('ready');
    expect(store.getState().plugins).toHaveLength(1);

    await store.refresh({ force: true });
    expect(calls.list).toBe(2);
  });

  it('remembers a bridge that did not answer, instead of asking every time', async () => {
    const { bridge, calls } = fakeBridge({ listError: 'no bridge' });
    const store = createPluginStore(bridge);

    await store.refresh();
    await store.refresh();

    expect(store.getState().status).toBe('unavailable');
    expect(calls.list).toBe(1);
  });

  it('replaces the list when asked again, and keeps the session’s runs', async () => {
    /*
     * A defect the probe found (`ADR-0136`): the demo carrier resolves a moment
     * after the shell mounts, which reads as "another folder" — and the shell used
     * to *forget* on that, throwing away the run a scheduled plugin had just made
     * on the same page load. Reading again is what a different folder needs; what
     * a plugin did earlier in this sitting stays true.
     */
    const { bridge, calls } = fakeBridge({ plugins: [plugin()] });
    const store = createPluginStore(bridge);
    await store.refresh();
    store.record(run(1));

    await store.refresh({ force: true });

    expect(calls.list).toBe(2);
    expect(store.getState().status).toBe('ready');
    expect(store.getState().plugins).toHaveLength(1);
    expect(store.getState().runs.map((one) => one.at)).toEqual([1]);

    // And a real reset — the workspace is gone — clears both.
    store.forget();
    expect(store.getState().runs).toEqual([]);
  });

  it('remembers the newest runs, and only a few of them', async () => {
    const { bridge } = fakeBridge({});
    const store = createPluginStore(bridge);

    for (const at of [1, 2, 3, 4, 5, 6, 7]) {
      store.record(run(at));
    }

    // Newest first, capped: the list is a note about this sitting, not a log
    // (`ADR-0134` §6).
    expect(store.getState().runs.map((one) => one.at)).toEqual([7, 6, 5, 4, 3]);
  });

  it('keeps the list in step when a plugin is turned on or configured', async () => {
    const { bridge, calls } = fakeBridge({ plugins: [plugin({ enabled: false })] });
    const store = createPluginStore(bridge);
    await store.refresh();

    const reply = await store.setEnabled('word-count', true);

    expect(calls.enable).toBe(1);
    expect('value' in reply && reply.value.plugins[0]?.enabled).toBe(true);
    expect(store.getState().plugins[0]?.enabled).toBe(true);
  });

  it('uninstall replaces the list, and says where the program still is', async () => {
    /*
     * The store is what every surface reads, so an uninstall has to land in the
     * same place a toggle does — and the answer's `folder` is the half of the act
     * this application deliberately does not do (`ADR-0125` §5.5).
     */
    const { bridge } = fakeBridge({ plugins: [plugin({ enabled: true })] });
    const store = createPluginStore(bridge);
    await store.refresh();

    const reply = await store.uninstall('word-count');

    expect('value' in reply && reply.value.folder).toBe('.orgdown/plugins/word-count');
    expect(store.getState().plugins.map((one) => one.enabled)).toEqual([false]);
  });

  it('tells listeners when something changes, and stops when they leave', async () => {
    const { bridge } = fakeBridge({ plugins: [plugin()] });
    const store = createPluginStore(bridge);
    let heard = 0;
    const stop = store.subscribe(() => {
      heard += 1;
    });

    await store.refresh();
    store.record(run(1));
    expect(heard).toBe(2);

    stop();
    store.record(run(2));
    expect(heard).toBe(2);
  });
});
