import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { PLUGIN_PERMISSIONS } from '@orgdown/plugin-sdk';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { appPluginStore } from '../store/plugin-store';
import PluginsSection from './PluginsSection';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must seed a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/**
 * A workspace with a memory carrier, because the section writes entries.
 *
 * @param files - Files the carrier starts with, for the memories this section
 *   reads back (what a plugin produced).
 */
const seedWorkspace = (files: Readonly<Record<string, string>> = {}): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

/** One plugin, as the bridge describes it. */
const PLUGIN = {
  id: 'word-count',
  name: '字数统计',
  version: '1.0.0',
  description: '数一数一篇文章有多少字。',
  permissions: ['workspace:read'],
  triggers: ['capture', 'command'],
  enabled: false,
  config: {},
  configFile: '.orgdown/plugins/word-count/config.json',
  // No version requirement, so this application runs it (`ADR-0143`).
  engines: null,
  compatible: true,
};

/**
 * Answers every plugin route.
 *
 * A getter rather than a value: enabling a plugin asks the bridge to answer with
 * the list as it stands afterwards, and a stub frozen at the first answer would
 * test a bridge that ignores requests.
 *
 * @param current - The list as it stands now.
 * @param onCall - Called with each request, to assert what was asked.
 * @param run - What a run answers with.
 * @param unreadable - Folders the host could not read (`ADR-0193`).
 */
const stubBridge = (
  current: () => readonly unknown[],
  onCall?: (path: string, body: unknown) => void,
  run: unknown = { text: '12 个字', writes: [], captures: [], creates: [] },
  unreadable: readonly { readonly folder: string; readonly error: string }[] = [],
) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { readonly body?: string }) => {
      const path = url.replace(/^.*\/plugins/u, '/plugins');
      const body = init?.body === undefined ? undefined : (JSON.parse(init.body) as unknown);
      onCall?.(path, body);
      const answer =
        path === '/plugins/run'
          ? run
          : path === '/plugins/uninstall'
            ? { plugins: current(), unreadable, folder: '.orgdown/plugins/word-count' }
            : { plugins: current(), unreadable };
      return { ok: true, status: 200, text: async () => JSON.stringify(answer) };
    }),
  );
};

afterEach(() => {
  vi.unstubAllGlobals();
  /*
   * The store is the application's, so it outlives a test. Forgetting it is what
   * the shell does when the folder changes (`PluginCommands`), which is also
   * exactly what one test needs from the next.
   */
  appPluginStore.forget();
});

describe('PluginsSection', () => {
  it('has a label in the interface’s language for every permission the contract names', async () => {
    /*
     * `ADR-0192` put the vocabularies in one package so the interface cannot be
     * a word behind the host; this is the other half of that — a permission the
     * host honours and the interface prints as `activity:read` is a switch
     * nobody can decide about (`ADR-0244`). The list is read from the contract,
     * so a word added there fails here until somebody writes its label.
     */
    seedWorkspace();
    stubBridge(() => [{ ...PLUGIN, permissions: [...PLUGIN_PERMISSIONS] }]);
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    for (const permission of PLUGIN_PERMISSIONS) {
      expect(
        within(section).queryByText(permission),
        `${permission} 在设置里还是那个英文词`,
      ).not.toBeInTheDocument();
    }
    expect(await within(section).findByText('读取这台机器记下的时段')).toBeInTheDocument();
  });

  it('shows what a plugin has produced, and makes a produced note a link', async () => {
    /*
     * `ADR-0150` remembers which paths a plugin created, so the application can
     * refresh them instead of asking about them; `ADR-0246` shows that memory,
     * because "where did that file go" had no answer anywhere in the interface
     * after the run sentence scrolled away.
     */
    seedWorkspace({
      '.orgdown/plugins/word-count/produced.json': JSON.stringify([
        'journal/attachments/字数-2026-09-16.md',
        'notes/周报.org',
      ]),
    });
    stubBridge(() => [PLUGIN]);
    render(
      <MemoryRouter>
        <PluginsSection />
      </MemoryRouter>,
    );

    const section = await screen.findByRole('region', { name: '插件' });
    expect(await within(section).findByText('它产出过的文件（2）')).toBeInTheDocument();
    /* A file this workspace cannot open as a note is its path, not a link. */
    expect(within(section).getByText('journal/attachments/字数-2026-09-16.md')).toBeInTheDocument();
    /* A note it produced is a note: the reader can go there. */
    expect(within(section).getByRole('link', { name: 'notes/周报.org' })).toHaveAttribute(
      'href',
      `/notes/${encodeURIComponent('周报')}`,
    );
  });

  it('says nothing about produced files for a plugin that has produced none', async () => {
    seedWorkspace();
    stubBridge(() => [PLUGIN]);
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    await within(section).findByText('字数统计');
    expect(within(section).queryByText(/它产出过的文件/u)).not.toBeInTheDocument();
  });

  it('says that writing covers creating a file, not only changing one', async () => {
    seedWorkspace();
    stubBridge(() => [{ ...PLUGIN, permissions: ['workspace:read', 'workspace:write'] }]);
    render(<PluginsSection />);

    /*
     * `ADR-0140` added `creates` to what `workspace:write` covers and said the
     * label would follow; it did not, so the switch promised the smaller half.
     * A permission chip is what somebody decides trust from, so the chip has to
     * name both halves of the act.
     */
    const section = await screen.findByRole('region', { name: '插件' });
    expect(await within(section).findByText('请求写入工作区')).toBeInTheDocument();
    expect(within(section).queryByText('请求修改文件')).not.toBeInTheDocument();
  });

  it('lists what is installed, and what it asks for', async () => {
    seedWorkspace();
    stubBridge(() => [PLUGIN]);
    render(<PluginsSection />);

    /*
     * The manifest is the whole of what this application promises to read
     * (`ADR-0003`), so what it asks for is shown before the switch is flipped —
     * a permission nobody was told about is not one they granted. Since
     * `ADR-0134` the same is true of *when* it wants to run: a plugin that will
     * wake on every capture is a plugin that keeps running after this dialog is
     * closed, and that is a thing to say before the switch, not after.
     */
    const section = await screen.findByRole('region', { name: '插件' });
    expect(await within(section).findByText('字数统计')).toBeInTheDocument();
    const pluginRow = within(section).getByText('字数统计').closest('li');
    expect(pluginRow).not.toBeNull();
    expect(pluginRow).not.toHaveClass('rounded-card');
    expect(pluginRow).not.toHaveClass('bg-bg-ui');
    expect(pluginRow?.closest('ul')).toHaveClass('border-y', 'border-border-toolbar');
    expect(within(section).getByText('1.0.0')).toBeInTheDocument();
    expect(within(section).getByText('读取工作区文件')).toBeInTheDocument();
    expect(within(section).getByText('捕捉之后自动跑')).toBeInTheDocument();
    expect(within(section).getByText('命令面板里一项')).toBeInTheDocument();
    expect(within(section).getByText('数一数一篇文章有多少字。')).toBeInTheDocument();
  });

  it('says what a transcriber plugin is for', async () => {
    /*
     * `transcribe` is the fourth trigger (`ADR-0185`), and this row never
     * learned about it: its own copy of the trigger list stopped at `schedule`,
     * so the chip for a transcriber had no words. The vocabulary now comes from
     * the contract (`ADR-0192`), and the type checker is what noticed — this
     * test is what keeps the *sentence* there.
     */
    seedWorkspace();
    stubBridge(() => [
      { ...PLUGIN, id: 'whisper-transcribe', name: '本地转写', triggers: ['transcribe'] },
    ]);
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    expect(await within(section).findByText('本地转写')).toBeInTheDocument();
    expect(within(section).getByText('录音上按「转文字」时跑')).toBeInTheDocument();
  });

  it('names a folder it could not read, and says why', async () => {
    /*
     * A plugin the host cannot read used to be **absent**: the list simply did
     * not have it, and somebody who had just copied a folder in had nothing to
     * go on (`ADR-0193`). The sentence is the host's own — the same one
     * `pnpm plugin:check` prints (`ADR-0192`).
     */
    seedWorkspace();
    const unreadable = [
      { folder: 'half-written', error: '声明了 capture 就要同时声明 workspace:read。' },
    ];
    stubBridge(
      () => [{ ...PLUGIN }],
      undefined,
      { text: '12 个字', writes: [], captures: [], creates: [] },
      unreadable,
    );
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    expect(await within(section).findByText('half-written')).toBeInTheDocument();
    expect(
      within(section).getByText('这个文件夹没有读成插件：声明了 capture 就要同时声明 workspace:read。'),
    ).toBeInTheDocument();
    // And the readable one is still a plugin.
    expect(within(section).getByText('字数统计')).toBeInTheDocument();
  });

  it('turns one on, and shows the list the bridge answered with', async () => {
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    let enabled = false;
    stubBridge(
      () => [{ ...PLUGIN, enabled }],
      (path, body) => {
        calls.push({ path, body });
        if (path === '/plugins/enable' && (body as { enabled?: boolean }).enabled === true) {
          enabled = true;
        }
      },
    );
    const user = userEvent.setup();
    render(<PluginsSection />);

    const toggle = await screen.findByRole('checkbox', { name: '启用' });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);

    await waitFor(() => expect(screen.getByRole('checkbox', { name: '启用' })).toBeChecked());
    // The list was read first; what matters is what the switch asked for.
    expect(calls).toContainEqual({
      path: '/plugins/enable',
      body: { id: 'word-count', enabled: true },
    });
  });

  it('runs one over a file it asked to read, and shows what came back', async () => {
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubBridge(
      () => [{ ...PLUGIN, enabled: true }],
      (path, body) => calls.push({ path, body }),
    );
    const user = userEvent.setup();
    render(<PluginsSection />);

    await user.type(await screen.findByLabelText('字数统计 要读的文件'), 'notes/reading.org');
    await user.click(screen.getByRole('button', { name: '运行' }));

    expect(await screen.findByText('12 个字')).toBeInTheDocument();
    expect(calls).toContainEqual({
      path: '/plugins/run',
      body: { id: 'word-count', path: 'notes/reading.org' },
    });
  });

  it('cannot be run until it is enabled', async () => {
    seedWorkspace();
    stubBridge(() => [PLUGIN]);
    render(<PluginsSection />);

    // Enabling is permission to be asked; a disabled plugin is not asked.
    expect(await screen.findByRole('button', { name: '运行' })).toBeDisabled();
  });

  it('shows a plugin this version will not run, and refuses to promise otherwise', async () => {
    seedWorkspace();
    stubBridge(() => [
      {
        ...PLUGIN,
        enabled: false,
        compatible: false,
        engines: '>=2.0.0',
        incompatibleReason: '它要求 OrgDown 的版本是 >=2.0.0，现在是 0.1.0。',
      },
    ]);
    render(<PluginsSection />);

    /*
     * `ADR-0143`: the plugin stays listed — the user installed it and is owed
     * the reason it does nothing — and the switch that would promise a run is
     * not offered in a shape that pretends it works.
     */
    expect(await screen.findByText(/它要求 OrgDown 的版本是 >=2\.0\.0/u)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '启用' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '运行' })).toBeDisabled();
  });

  it('uninstalls by forgetting the name, and says where the program still is', async () => {
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubBridge(
      () => [{ ...PLUGIN, enabled: false }],
      (path, body) => calls.push({ path, body }),
    );
    const user = userEvent.setup();
    render(<PluginsSection />);

    await user.click(await screen.findByRole('button', { name: '卸载' }));

    /*
     * Uninstall is about the list, not the folder (`ADR-0125` §5.5): what the
     * user gets back is a sentence they can act on, because "uninstalled" and
     * "gone" are not the same thing.
     */
    expect(calls).toContainEqual({ path: '/plugins/uninstall', body: { id: 'word-count' } });
    expect(await screen.findByText(/程序还在 \.orgdown\/plugins\/word-count\//u)).toBeInTheDocument();
  });

  it('says what to install when the machine has nothing', async () => {
    seedWorkspace();
    stubBridge(() => []);
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    expect(await within(section).findByText(/还没有安装插件/u)).toBeInTheDocument();
    expect(within(section).getByText('.orgdown/plugins/<id>/')).toBeInTheDocument();
    // A plugin folder is the whole of the extension story so far, and the
    // example in the repository is where to copy one from.
    expect(within(section).getByText('examples/word-count')).toBeInTheDocument();
  });

  it('shows a capture-triggered run, because that is the only place it speaks', async () => {
    /*
     * A run nobody asked for says nothing anywhere else (`PluginRunNotice` is
     * for commands), so the settings are where "it ran while you were writing"
     * can be read — including how many entries the application wrote for it.
     */
    seedWorkspace();
    stubBridge(() => [{ ...PLUGIN, enabled: true }]);
    appPluginStore.record({
      id: 'word-count',
      name: '字数统计',
      via: 'capture',
      at: 1,
      result: { text: '刚记下的这条有 3 个字。', writes: [], captures: ['#家务 买牛奶'], creates: [] },
      written: 1,
    });
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    expect(within(section).getByText('这次打开期间自动运行过')).toBeInTheDocument();
    expect(within(section).getByText('刚记下的这条有 3 个字。')).toBeInTheDocument();
    expect(
      within(section).getByText(/它请求写入随记 1 条，已经替你写了 1 条。/u),
    ).toBeInTheDocument();
  });

  it('shows what a plugin is configured with, and writes a change back', async () => {
    /*
     * `F-DP-003` US3.4, and the reason it exists: a plugin that needs an API key
     * should not require the user to open a hidden folder — but the page must not
     * pretend to understand the key either. It shows what the file says, adds and
     * removes rows, and hands the result over (`ADR-0125` §5.2).
     */
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubBridge(
      () => [{ ...PLUGIN, enabled: true, config: { unit: 'words' } }],
      (path, body) => calls.push({ path, body }),
    );
    const user = userEvent.setup();
    render(<PluginsSection />);

    const name = await screen.findByLabelText('字数统计 配置名 1');
    const value = screen.getByLabelText('字数统计 配置值 1');
    expect(name).toHaveValue('unit');
    expect(value).toHaveValue('words');
    // The row says where the file is, because it is a file a person can edit.
    expect(
      screen.getByText('.orgdown/plugins/word-count/config.json'),
    ).toBeInTheDocument();

    await user.clear(value);
    await user.type(value, '个字');
    await user.click(screen.getByRole('button', { name: '加一项' }));
    await user.type(screen.getByLabelText('字数统计 配置名 2'), 'limit');
    await user.type(screen.getByLabelText('字数统计 配置值 2'), '120');
    await user.click(screen.getByRole('button', { name: '保存配置' }));

    await waitFor(() => {
      expect(calls).toContainEqual({
        path: '/plugins/config',
        // A plain number is stored as one, because that is what a hand-edited
        // file would mean (`config.ts`).
        body: { id: 'word-count', config: { unit: '个字', limit: 120 } },
      });
    });
  });

  it('says a broken configuration out loud, and saving replaces it', async () => {
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubBridge(
      () => [
        {
          ...PLUGIN,
          enabled: true,
          configError: '.orgdown/plugins/word-count/config.json 不是合法的 JSON。',
        },
      ],
      (path, body) => calls.push({ path, body }),
    );
    const user = userEvent.setup();
    render(<PluginsSection />);

    // A run would be refused for the same reason, so the row has to say it — and
    // the way out is to write a good one right here.
    expect(
      await screen.findByText(/不是合法的 JSON。.*保存一次就会覆盖成这里的值/u),
    ).toBeInTheDocument();

    // A file the host cannot read is not rows the editor can show, so the way out
    // starts with an empty row.
    await user.click(screen.getByRole('button', { name: '加一项' }));
    await user.type(screen.getByLabelText('字数统计 配置名 1'), 'unit');
    await user.type(screen.getByLabelText('字数统计 配置值 1'), 'words');
    await user.click(screen.getByRole('button', { name: '保存配置' }));

    await waitFor(() => {
      expect(calls).toContainEqual({
        path: '/plugins/config',
        body: { id: 'word-count', config: { unit: 'words' } },
      });
    });
  });

  it('leaves an unfilled row out rather than storing an empty key', async () => {
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubBridge(
      () => [{ ...PLUGIN, enabled: true }],
      (path, body) => calls.push({ path, body }),
    );
    const user = userEvent.setup();
    render(<PluginsSection />);

    // Somebody added a row and has not filled it in yet — or emptied a key to
    // delete it. Either way it is not a setting.
    await user.click(await screen.findByRole('button', { name: '加一项' }));
    await user.click(screen.getByRole('button', { name: '保存配置' }));

    await waitFor(() => {
      expect(calls).toContainEqual({ path: '/plugins/config', body: { id: 'word-count', config: {} } });
    });
  });

  it('removes a setting by removing its row', async () => {
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubBridge(
      () => [{ ...PLUGIN, enabled: true, config: { unit: 'words', limit: 120 } }],
      (path, body) => calls.push({ path, body }),
    );
    const user = userEvent.setup();
    render(<PluginsSection />);

    // The first row is `limit` after the editor sorts by what the file holds…
    // no: the order is the file's own, and the row says which is which.
    const names = await screen.findAllByLabelText(/字数统计 配置名/u);
    const at = names.findIndex((input) => (input as HTMLInputElement).value === 'unit');
    expect(at).toBeGreaterThanOrEqual(0);
    await user.click(screen.getByLabelText(`删掉 字数统计 的第 ${String(at + 1)} 项`));
    await user.click(screen.getByRole('button', { name: '保存配置' }));

    await waitFor(() => {
      expect(calls).toContainEqual({
        path: '/plugins/config',
        body: { id: 'word-count', config: { limit: 120 } },
      });
    });
  });

  it('says how often a scheduled plugin runs, and when it last did', async () => {
    /*
     * `ADR-0136`: "每天自动跑" without a date is a promise nobody can check, and
     * the chip says the cadence rather than the bare fact that it can be woken.
     */
    seedWorkspace();
    stubBridge(() => [
      {
        ...PLUGIN,
        enabled: true,
        triggers: ['schedule'],
        schedule: 'week',
        lastRun: new Date(2026, 8, 10, 8, 5).toISOString(),
      },
    ]);
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    expect(within(section).getByText('每周自动跑')).toBeInTheDocument();
    expect(within(section).getByText(/上次运行：2026-09-10 08:05/u)).toBeInTheDocument();
    // And it says what will actually happen, since there is no daemon.
    expect(within(section).getByText(/在一个新的日子打开应用就会跑一次/u)).toBeInTheDocument();
  });

  it('lists a scheduled run beside the capture ones', async () => {
    // Both are runs nobody asked for, so both are in the same list
    // (`ADR-0136` §6).
    seedWorkspace();
    stubBridge(() => [{ ...PLUGIN, enabled: true, triggers: ['schedule'], schedule: 'day' }]);
    appPluginStore.record({
      id: 'daily',
      name: '每天的',
      via: 'schedule',
      at: 7,
      result: { text: '今天也跑过了', writes: [], captures: [], creates: [] },
    });
    render(<PluginsSection />);

    const section = await screen.findByRole('region', { name: '插件' });
    expect(within(section).getByText('这次打开期间自动运行过')).toBeInTheDocument();
    expect(within(section).getByText('今天也跑过了')).toBeInTheDocument();
  });
});
