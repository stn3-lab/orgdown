import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ShellWorkspaceBridge } from '@/shared/lib/storage';

/*
 * The desktop shape: the shell has already asked the user for a folder, and the
 * window opens that one instead of a browser carrier. This is the seam that
 * decides which folder the app reads, so it is worth a test even though the IPC
 * behind it can only be exercised in Electron (`ADR-0039`).
 */

/** A shell bridge over a folder that lives in a Map. */
const bridgeOver = (files: Record<string, string>): ShellWorkspaceBridge => ({
  read: async () => ({ path: '/Users/san/Notes', name: 'Notes' }),
  choose: async () => ({ path: '/Users/san/Notes', name: 'Notes' }),
    recent: async () => ({
      current: { path: '/Users/san/Notes', name: 'Notes' },
      folders: [{ path: '/Users/san/Notes', name: 'Notes' }],
    }),
    switchTo: async (path) => ({ path, name: path.split('/').pop() ?? path }),
  list: async (directory) =>
    Object.keys(files)
      .filter((path) => (directory === undefined ? true : path.startsWith(`${directory}/`)))
      .sort(),
  readText: async (path) => files[path] ?? null,
  writeText: async (path, text) => {
    files[path] = text;
  },
  readBytes: async () => null,
  writeBytes: async () => undefined,
  remove: async (path) => {
    delete files[path];
  },
  modifiedAt: async () => null,
  fingerprint: async () => 'stamps',
});

const renderApp = async () => {
  vi.resetModules();
  const { default: App } = await import('./App');
  render(<App />);
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('running inside the desktop shell', () => {
  it('opens the folder the shell chose, not a browser carrier', async () => {
    /*
     * A journal bucket, written the way the app writes them, so the timeline has
     * something only this folder could have produced.
     */
    vi.stubGlobal('orgdownShell', {
      workspace: bridgeOver({
        'journal/2026/2026-09-14.org': [
          '#+TITLE: 2026-09-14',
          '',
          '* 2026-09-14 Monday',
          '** 09:00 桌面外壳里的这一条',
          '  :PROPERTIES:',
          '  :ID: shell-1',
          '  :CREATED: 2026-09-14T01:00:00.000Z',
          '  :UPDATED: 2026-09-14T01:00:00.000Z',
          '  :END:',
          '  只可能来自外壳选定的那个文件夹。',
          '',
        ].join('\n'),
      }),
    });

    await renderApp();

    expect(await screen.findByText(/桌面外壳里的这一条/)).toBeInTheDocument();
  });

  it('shows the file header title in the list, the document and its tab', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('orgdownShell', {
      workspace: bridgeOver({
        'project/setup.org': [
          '# export setup',
          ':PROPERTIES:',
          ':ID: setup-note',
          ':END:',
          '#+STARTUP: overview',
          '',
          '#+TITLE: The real title',
          '#+SUBTITLE: Read from the file header',
          '#+AUTHOR: San',
          '',
          '* Body',
          '  The title is metadata, not the file name.',
          '',
        ].join('\n'),
      }),
    });
    window.history.replaceState({}, '', '/notes');

    await renderApp();

    const row = await screen.findByRole('link', { name: 'The real title' });
    expect(row).not.toHaveTextContent('setup');

    await user.click(row);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'The real title' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Read from the file header')).toBeInTheDocument();

    const strip = screen.getByRole('navigation', { name: '窗口标签' });
    expect(within(strip).getByRole('link', { name: 'The real title' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(strip).queryByText('setup')).not.toBeInTheDocument();
  });
});
