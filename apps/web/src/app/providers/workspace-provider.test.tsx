import { act, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShellWorkspaceBridge } from '@/shared/lib/storage';
import type { Workspace } from './workspace-context';
import { useWorkspace } from './workspace-context';
import { WorkspaceProvider } from './workspace-provider';

/** A shell workspace whose files and write failures a test can control. */
const shellBridge = (files: Map<string, string>) => {
  const state = { failWrites: false };
  const workspace = { path: '/Users/san/Notes', name: 'Notes' };
  const bridge: ShellWorkspaceBridge = {
    read: async () => workspace,
    choose: async () => workspace,
    recent: async () => ({ current: workspace, folders: [workspace] }),
    switchTo: async (path) => ({ path, name: path.split('/').pop() ?? path }),
    list: async (directory) =>
      [...files.keys()]
        .filter((path) => (directory === undefined ? true : path.startsWith(`${directory}/`)))
        .sort(),
    readText: async (path) => files.get(path) ?? null,
    writeText: async (path, text) => {
      if (state.failWrites) {
        throw new Error('disk unavailable');
      }
      files.set(path, text);
    },
    readBytes: async () => null,
    writeBytes: async () => undefined,
    remove: async (path) => {
      files.delete(path);
    },
    modifiedAt: async () => null,
    fingerprint: async () => 'unchanged',
  };
  return { bridge, state };
};

describe('WorkspaceProvider settings', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('merges concurrent patches and writes them in order', async () => {
    const files = new Map<string, string>([
      ['.orgdown/config.json', JSON.stringify({ version: 1, journalGranularity: 'weekly' })],
    ]);
    const { bridge } = shellBridge(files);
    vi.stubGlobal('orgdownShell', { workspace: bridge });
    const latest = { current: null as Workspace | null };
    const Probe = () => {
      latest.current = useWorkspace();
      return null;
    };
    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>,
    );

    await waitFor(() => expect(latest.current?.status).toBe('directory'));
    const update = latest.current?.updateSettings;
    expect(update).toBeDefined();

    await act(async () => {
      await Promise.all([
        update?.({ notesLayout: 'grid' }),
        update?.({ notesSort: 'recent' }),
      ]);
    });

    expect(latest.current?.settings).toMatchObject({
      notesLayout: 'grid',
      notesSort: 'recent',
    });
    expect(JSON.parse(files.get('.orgdown/config.json') ?? '{}')).toMatchObject({
      notesLayout: 'grid',
      notesSort: 'recent',
    });
  });

  it('keeps the local choice when persistence fails', async () => {
    const files = new Map<string, string>();
    const { bridge, state } = shellBridge(files);
    vi.stubGlobal('orgdownShell', { workspace: bridge });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const latest = { current: null as Workspace | null };
    const Probe = () => {
      latest.current = useWorkspace();
      return null;
    };
    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>,
    );

    await waitFor(() => expect(latest.current?.status).toBe('directory'));
    state.failWrites = true;

    await act(async () => {
      await latest.current?.updateSettings({ notesLayout: 'grid' });
    });

    expect(latest.current?.settings.notesLayout).toBe('grid');
    expect(warning).toHaveBeenCalledWith(
      'OrgDown: workspace settings could not be persisted.',
      expect.any(Error),
    );
  });

  it('mirrors the workspace appearance into the native shell', async () => {
    const files = new Map<string, string>([
      ['.orgdown/config.json', JSON.stringify({ version: 1, appearance: 'light' })],
    ]);
    const { bridge } = shellBridge(files);
    const setAppearance = vi.fn();
    vi.stubGlobal('orgdownShell', { workspace: bridge, setAppearance });
    const latest = { current: null as Workspace | null };
    const Probe = () => {
      latest.current = useWorkspace();
      return null;
    };
    render(
      <WorkspaceProvider>
        <Probe />
      </WorkspaceProvider>,
    );

    await waitFor(() => expect(latest.current?.status).toBe('directory'));
    expect(setAppearance).toHaveBeenCalledWith('light');
  });
});
