import { describe, expect, it } from 'vitest';
import type { PluginInfo, PluginReply, PluginRunResult } from '@/shared/api/plugin-bridge';
import type { PluginOutcomeTarget } from './plugin-outcomes';
import type { PluginRunRecord, PluginStore } from '../store/plugin-store';
import { runPluginNow } from './run-plugin';

/**
 * The writers a run needs, with the produced-files memory kept in a set.
 *
 * `ADR-0150`: a plugin may write again what it produced, so a run's deps are one
 * object — the writers and what the workspace remembers about ownership.
 *
 * @param overrides - The parts this test cares about.
 * @returns The target to hand a run.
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

const plugin: PluginInfo = {
  id: 'word-count',
  name: '字数统计',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:read'],
  enabled: true,
  triggers: ['command'],
  config: {},
  configFile: '.orgdown/plugins/word-count/config.json',
  schedule: null,
  lastRun: null,
  // A fixture declares no version requirement and matches (`ADR-0143`).
  engines: null,
  compatible: true,
};

/** A store whose one run answers what the test says. */
const fakeStore = (
  reply: PluginReply<PluginRunResult>,
): {
  readonly store: PluginStore;
  readonly recorded: PluginRunRecord[];
  readonly asked: { readonly id: string; readonly path: string | undefined }[];
} => {
  const recorded: PluginRunRecord[] = [];
  const asked: { id: string; path: string | undefined }[] = [];
  const store: PluginStore = {
    subscribe: () => () => undefined,
    getState: () => ({ status: 'ready', plugins: [plugin], runs: [], unreadable: [] }),
    refresh: async () => undefined,
    record: (run) => recorded.push(run),
    forget: () => undefined,
    run: async (id, path) => {
      asked.push({ id, path });
      return reply;
    },
    setEnabled: async () => ({ value: { plugins: [plugin], unreadable: [] } }),
    setConfig: async () => ({ value: { plugins: [plugin], unreadable: [] } }),
    uninstall: async () => ({ value: { plugins: [plugin], folder: '' } }),
    checkSchedule: async () => ({ value: [] }),
    triggerCapture: async () => ({ value: [] }),
  };
  return { store, recorded, asked };
};

describe('runPluginNow', () => {
  it('asks the bridge, writes the entries it asked for, and counts them', async () => {
    /*
     * One path for the 运行 button and for a command in the palette, because
     * they are the same act (`ADR-0134`). New entries are additions, which
     * `ADR-0026` lets the application write directly — through its own writer,
     * so the plugin never touches a file (`ADR-0036`).
     */
    const written: string[] = [];
    const { store, recorded, asked } = fakeStore({
      value: { text: '12 个字', writes: [], captures: ['一条', '两条'], creates: [] },
    });

    await runPluginNow(
      plugin,
      'command',
      { path: 'notes/reading.org' },
      {
        store,
        outcomes: outcomesWith({
          write: async (text) => {
            written.push(text);
          },
        }),
        now: () => 5,
      },
    );

    expect(asked).toEqual([{ id: 'word-count', path: 'notes/reading.org' }]);
    expect(written).toEqual(['一条', '两条']);
    expect(recorded).toEqual([
      {
        id: 'word-count',
        name: '字数统计',
        via: 'command',
        at: 5,
        result: { text: '12 个字', writes: [], captures: ['一条', '两条'], creates: [] },
        written: 2,
        created: [],
        // Nothing of its own was refreshed: this run only asked for entries.
        updated: [],
      },
    ]);
  });

  it('creates the files it asked for, and counts them', async () => {
    /*
     * `ADR-0140`: a derivative — a deck, a report, a script — is a **new** file,
     * and the application creates it directly (undoable, like any other new
     * thing), the way `ADR-0026` says additions work. A change to a file that is
     * already there stays a proposal.
     */
    const created: { readonly path: string; readonly text: string }[] = [];
    const { store, recorded } = fakeStore({
      value: {
        text: '写好了',
        writes: [],
        captures: [],
        creates: [{ path: 'journal/attachments/提纲.md', text: '# 提纲\n' }],
      },
    });

    await runPluginNow(plugin, 'command', {}, {
      store,
      outcomes: outcomesWith({
        create: async (path, text) => {
          created.push({ path, text });
        },
      }),
    });

    expect(created).toEqual([{ path: 'journal/attachments/提纲.md', text: '# 提纲\n' }]);
    expect(recorded[0]?.created).toEqual(['journal/attachments/提纲.md']);
    expect(recorded[0]?.written).toBe(0);
  });

  it('counts a file it could not create by not counting it', async () => {
    // The application refuses a path that is already there (overwriting is an
    // edit), and the run still reports what the plugin asked for.
    const { store, recorded } = fakeStore({
      value: {
        text: '写好了',
        writes: [],
        captures: [],
        creates: [{ path: 'notes/reading.org', text: '…' }],
      },
    });

    await runPluginNow(plugin, 'manual', {}, {
      store,
      outcomes: outcomesWith({
        create: async () => {
          throw new Error('notes/reading.org 已经在了。');
        },
      }),
    });

    expect(recorded[0]?.created).toEqual([]);
    expect(recorded[0]?.result?.creates).toHaveLength(1);
  });

  it('refreshes a file the plugin produced, and only that one', async () => {
    /*
     * `ADR-0150`: a plugin may write again what it produced — that is what a
     * connector or a derivative needs — while a change to anybody else's file
     * stays a proposal. The two are one rule with ownership in the middle.
     */
    const updated: { readonly path: string; readonly text: string }[] = [];
    const { store, recorded } = fakeStore({
      value: {
        text: '更新了',
        writes: [
          { path: 'journal/attachments/字数.md', content: '594 words' },
          { path: 'notes/reading.org', content: '整篇新内容' },
        ],
        captures: [],
        creates: [],
      },
    });

    await runPluginNow(plugin, 'manual', {}, {
      store,
      outcomes: outcomesWith(
        {
          update: async (path, text) => {
            updated.push({ path, text });
          },
        },
        ['journal/attachments/字数.md'],
      ),
    });

    // Its own file was rewritten; the note it does not own was left alone and is
    // still in the answer, which is what a row reports as 它请求修改.
    expect(updated).toEqual([{ path: 'journal/attachments/字数.md', text: '594 words' }]);
    expect(recorded[0]?.updated).toEqual(['journal/attachments/字数.md']);
    expect(recorded[0]?.result?.writes.map((write) => write.path)).toEqual([
      'journal/attachments/字数.md',
      'notes/reading.org',
    ]);
  });

  it('remembers the files it created, so the next run may refresh them', async () => {
    // What a plugin produced this time is what it may write again next time.
    const remembered: (readonly string[])[] = [];
    const { store } = fakeStore({
      value: {
        text: '产好了',
        writes: [],
        captures: [],
        creates: [{ path: 'journal/attachments/字数.md', text: '594 words' }],
      },
    });

    await runPluginNow(plugin, 'manual', {}, {
      store,
      outcomes: outcomesWith({
        rememberProduced: async (_id, paths) => {
          remembered.push(paths);
        },
      }),
    });

    expect(remembered).toEqual([['journal/attachments/字数.md']]);
  });

  it('reports a change it asked for without making it', async () => {
    /*
     * `writes` is a change to what somebody already wrote, and that is the one
     * thing a plugin may never have done for it: the run is recorded with the
     * paths so a surface can say 它请求修改, and the writer is not called at all.
     */
    const written: string[] = [];
    const { store, recorded } = fakeStore({
      value: {
        text: '我想改一句',
        writes: [{ path: 'notes/reading.org', content: '整篇新内容' }],
        captures: [],
        creates: [],
      },
    });

    await runPluginNow(plugin, 'manual', { path: 'notes/reading.org' }, {
      store,
      outcomes: outcomesWith({
        write: async (text) => {
          written.push(text);
        },
      }),
    });

    expect(written).toEqual([]);
    expect(recorded[0]?.result?.writes[0]?.path).toBe('notes/reading.org');
    expect(recorded[0]?.written).toBe(0);
  });

  it('records why a run did not happen', async () => {
    const { store, recorded } = fakeStore({ error: '插件「字数统计」还没有启用。' });

    const record = await runPluginNow(plugin, 'manual', {}, { store, outcomes: outcomesWith() });

    expect(record.error).toBe('插件「字数统计」还没有启用。');
    expect(recorded).toEqual([record]);
    expect(record.result).toBeUndefined();
  });
});
