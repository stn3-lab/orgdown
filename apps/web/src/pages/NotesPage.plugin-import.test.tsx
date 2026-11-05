import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import { CommandProvider } from '@/features/commands';
import NotesPage from './NotesPage';

/*
 * A file the application does not read, and a plugin that does (`ADR-0163`).
 *
 * This is the whole path in one test: the dialog offers the plugin's format, the
 * file travels as base64 over the bridge, the plugin's document becomes a note in
 * the **plan** the user sees first, and only pressing 导入 writes it.
 */
const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must set a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** One installed plugin that reads `.csv`. */
const plugin = (overrides: Partial<PluginInfo> = {}): PluginInfo => ({
  id: 'zotero-csv',
  name: 'Zotero 导出（CSV）',
  version: '1.0.0',
  description: '',
  permissions: [],
  enabled: true,
  triggers: [],
  config: {},
  configFile: '.orgdown/plugins/zotero-csv/config.json',
  schedule: null,
  lastRun: null,
  engines: null,
  compatible: true,
  imports: [{ extension: 'csv', name: 'Zotero 导出（CSV）' }],
  ...overrides,
});

const installed = vi.hoisted(() => ({ current: [] as readonly PluginInfo[] }));

vi.mock('@/features/plugins/store/plugin-store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/plugins/store/plugin-store')>();
  return {
    ...actual,
    usePluginStore: () => ({ status: 'ready', plugins: installed.current, runs: [] }),
  };
});

/** What the bridge answered, and what it was asked. */
const bridge = vi.hoisted(() => ({
  bodies: [] as unknown[],
  answer: { text: '', kept: [] as readonly { readonly reason: string; readonly text: string }[] },
}));

/** Points the workspace at an empty one, and answers the bridge's HTTP call. */
const seed = (): Workspace['storage'] => {
  const storage = createMemoryStorage({});
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter>
        <NotesPage />
      </MemoryRouter>
    </CommandProvider>,
  );

/**
 * A file whose bytes a test can read back.
 *
 * jsdom's `File` has no `arrayBuffer()` — the method every browser has had since
 * 2019, and the one the dialog uses for a package or a plugin's format — so the
 * fixture defines it rather than the dialog pretending not to need it.
 *
 * @param text - What the file says.
 * @param name - The file's name.
 * @returns The file, with its bytes reachable.
 */
const csvFile = (text: string, name: string): File => {
  const file = new File([text], name, { type: 'text/csv' });
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new TextEncoder().encode(text).buffer,
  });
  return file;
};

/** Reads the documents written as stable note bundles. */
const createdNoteTexts = async (storage: Workspace['storage']): Promise<readonly string[]> => {
  const paths = (await storage.list('notes')).filter((path) =>
    /^notes\/\d{4}-\d{2}-\d{2}\/[^/]+\/[^/]+\.org$/u.test(path),
  );
  return Promise.all(paths.map(async (path) => (await storage.readText(path)) ?? ''));
};

afterEach(() => {
  installed.current = [];
  bridge.bodies = [];
  vi.unstubAllGlobals();
  workspaceRef.current = null;
});

describe('importing a format a plugin reads', () => {
  it('offers the plugin’s format, asks it, and writes what it answered', async () => {
    const user = userEvent.setup();
    installed.current = [plugin()];
    bridge.answer = {
      text: '#+TITLE: 我的文库\n\n* 一篇论文\n  - 作者：Ada Lovelace\n',
      kept: [{ reason: 'html', text: '<p>…</p>' }],
    };
    const posted: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: { readonly body?: string }) => {
      posted.push(JSON.parse(init.body ?? '{}'));
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(bridge.answer),
      };
    });
    const storage = seed();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '视图与文件' }));
    await user.click(screen.getByRole('menuitem', { name: '导入文稿' }));
    // The picker accepts what the plugin offered, which is the only reason a
    // `.csv` can be chosen here at all.
    expect(screen.getByLabelText('选择要导入的文件').getAttribute('accept')).toContain('.csv');
    expect(screen.getByText(/插件格式/)).toBeInTheDocument();

    await user.upload(
      screen.getByLabelText('选择要导入的文件'),
      csvFile('Title\n一篇论文\n', '我的文库.csv'),
    );

    /*
     * The plan first (`ADR-0075`): the note the plugin's document describes, the
     * report it sent, and nothing on disk yet.
     */
    expect(await screen.findByText(/会新建 1 篇文稿/)).toBeInTheDocument();
    expect(screen.getByText('我的文库')).toBeInTheDocument();
    expect(screen.getByText(/HTML 原样保留/)).toBeInTheDocument();
    await expect(createdNoteTexts(storage)).resolves.toEqual([]);

    // The bytes travel base64, because JSON has no bytes (`ADR-0163` §4).
    const request = posted[0] as {
      readonly id: string;
      readonly name: string;
      readonly bytes: string;
    };
    expect(request.id).toBe('zotero-csv');
    expect(request.name).toBe('我的文库.csv');
    expect(Buffer.from(request.bytes, 'base64').toString('utf8')).toBe('Title\n一篇论文\n');

    await user.click(screen.getByRole('button', { name: '导入' }));
    /*
     * The note is named by the plugin's own `#+TITLE:` rather than by the file,
     * and the title line is written **once**: the document the plugin answered
     * with had it, and the note the application writes has its own (`ADR-0075`'s
     * shape, `ADR-0163` §5).
     */
    await expect(createdNoteTexts(storage)).resolves.toEqual([
      '#+TITLE: 我的文库\n#+STATUS: draft\n\n* 一篇论文\n  - 作者：Ada Lovelace\n',
    ]);
    expect(await screen.findByText(/已导入 1 篇/)).toBeInTheDocument();
  });

  it('shows what the plugin said when it could not read the file', async () => {
    /*
     * A reader that fails says so, by name (`ADR-0163` §5): falling back to
     * plain text would import somebody's spreadsheet as rubble and never mention
     * it.
     */
    const user = userEvent.setup();
    installed.current = [plugin()];
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 502,
      text: async () => JSON.stringify({ error: '这看起来不是 Zotero 导出的 CSV：没有 Title 这一列。' }),
    }));
    seed();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '视图与文件' }));
    await user.click(screen.getByRole('menuitem', { name: '导入文稿' }));
    await user.upload(
      screen.getByLabelText('选择要导入的文件'),
      csvFile('日期,金额\n2026-01-01,12\n', '账本.csv'),
    );

    expect(await screen.findByText(/1 个读不了/)).toBeInTheDocument();
    expect(screen.getByText(/没有 Title 这一列/)).toBeInTheDocument();
    // And nothing was planned, so the import button has nothing to do.
    expect(screen.getByText(/会新建 0 篇文稿/)).toBeInTheDocument();
  });
});
