import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { CommandProvider, useCommandHost } from '@/features/commands';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { appPluginStore } from '../store/plugin-store';
import PluginCommands from './PluginCommands';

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

/*
 * The note in front, which is what a command runs a reading plugin over. The
 * provider that owns it needs the note repository, and a plugin's path is not
 * what this test is about — so the seam is stubbed rather than the whole window.
 */
vi.mock('@/features/open-documents', () => ({
  useOpenDocuments: () => ({ active: 'reading' }),
}));

/** One plugin, as the bridge describes it. */
const PLUGIN = {
  id: 'word-count',
  name: '字数统计',
  version: '1.0.0',
  description: '',
  permissions: ['workspace:read'],
  triggers: ['command'],
  enabled: true,
};

/** A component that shows what the registry holds and can run one row. */
const Registry = () => {
  const { commands, run } = useCommandHost();
  return (
    <div>
      <ul aria-label="注册表">
        {commands.map((command) => (
          <li key={command.id}>{command.title}</li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          void run('plugin.word-count');
        }}
      >
        跑一下
      </button>
    </div>
  );
};

/** A workspace with a memory carrier, because a plugin's entry is written. */
const seedWorkspace = (): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const stubBridge = (
  plugins: readonly unknown[],
  onCall?: (path: string, body: unknown) => void,
) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { readonly body?: string }) => {
      const path = url.replace(/^.*\/plugins/u, '/plugins');
      const body = init?.body === undefined ? undefined : (JSON.parse(init.body) as unknown);
      onCall?.(path, body);
      const answer =
        path === '/plugins/run'
          ? { text: '12 个字', writes: [], captures: [], creates: [] }
          : { plugins };
      return { ok: true, status: 200, text: async () => JSON.stringify(answer) };
    }),
  );
};

const renderCommands = () =>
  render(
    <MemoryRouter>
      <CommandProvider>
        <PluginCommands />
        <Registry />
      </CommandProvider>
    </MemoryRouter>,
  );

afterEach(() => {
  vi.unstubAllGlobals();
  appPluginStore.forget();
});

describe('PluginCommands', () => {
  it('registers one row per enabled plugin that asked for a command', async () => {
    seedWorkspace();
    stubBridge([PLUGIN]);
    renderCommands();

    /*
     * A plugin's command is registered in the same registry as the
     * application's own (`ADR-0134`): it is found the same way, runs the same
     * way, and is as visible as anything built in — which is the whole reason to
     * register rather than to invent a second menu.
     */
    expect(await screen.findByText('插件：字数统计')).toBeInTheDocument();
  });

  it('runs the plugin over the note in front, and records what it answered', async () => {
    seedWorkspace();
    const calls: { readonly path: string; readonly body: unknown }[] = [];
    stubBridge([PLUGIN], (path, body) => calls.push({ path, body }));
    const user = userEvent.setup();
    renderCommands();

    await screen.findByText('插件：字数统计');
    await user.click(screen.getByRole('button', { name: '跑一下' }));

    await waitFor(() => {
      expect(calls).toContainEqual({
        path: '/plugins/run',
        // The note in front, which is what a reading plugin is run over.
        body: { id: 'word-count', path: 'notes/reading.org' },
      });
    });
    // The run is in the store, which is where the notice reads it from.
    expect(appPluginStore.getState().runs[0]?.via).toBe('command');
    expect(appPluginStore.getState().runs[0]?.result?.text).toBe('12 个字');
  });

  it('contributes nothing for a plugin that asked for nothing', async () => {
    seedWorkspace();
    // Enabled, and asking for a capture — which is not a command. And a plugin
    // that asked for a command but was never turned on is not a program this
    // application starts (`ADR-0065`).
    stubBridge([
      { ...PLUGIN, triggers: ['capture'] },
      { ...PLUGIN, id: 'off', triggers: ['command'], enabled: false },
    ]);
    renderCommands();

    await waitFor(() => {
      expect(appPluginStore.getState().status).toBe('ready');
    });
    expect(screen.queryByText(/插件：/u)).not.toBeInTheDocument();
  });
});
