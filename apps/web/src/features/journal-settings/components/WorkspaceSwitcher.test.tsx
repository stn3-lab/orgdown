import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShellWorkspace, ShellWorkspaceBridge } from '@/shared/lib/storage';
import WorkspaceSwitcher from './WorkspaceSwitcher';

/**
 * The list of folders this installation has worked in (`ADR-0252`).
 *
 * What matters is which entry is offered to switch to, and that pressing it asks
 * the shell for that exact path — the shell is what moves the service and
 * reloads the window, and a wrong path there would move the application to a
 * folder nobody asked for.
 */

/** Puts a shell bridge on the global, the way the preload does. */
const withShell = (bridge: ShellWorkspaceBridge | null): void => {
  const global = globalThis as { orgdownShell?: unknown };
  if (bridge === null) {
    delete global.orgdownShell;
    return;
  }
  global.orgdownShell = { workspace: bridge };
};

const bridge = (
  folders: ReadonlyArray<{ readonly path: string; readonly name: string }>,
  current: { readonly path: string; readonly name: string } | null,
  switchTo: (path: string) => Promise<ShellWorkspace | null> = async (path) => ({ path, name: path }),
): ShellWorkspaceBridge => ({
  read: async () => current,
  choose: async () => current,
  recent: async () => ({ current, folders }),
  switchTo,
  list: async () => [],
  readText: async () => null,
  writeText: async () => undefined,
  readBytes: async () => null,
  writeBytes: async () => undefined,
  remove: async () => undefined,
  modifiedAt: async () => null,
  fingerprint: async () => 'stamps',
});

afterEach(() => {
  withShell(null);
});

describe('the workspace switcher', () => {
  it('shows nothing at all in a browser', () => {
    withShell(null);
    const { container } = render(<WorkspaceSwitcher />);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing when this is the only folder in the installation', async () => {
    withShell(
      bridge([{ path: '/Users/san/Work', name: 'Work' }], {
        path: '/Users/san/Work',
        name: 'Work',
      }),
    );
    const { container } = render(<WorkspaceSwitcher />);

    await act(async () => {
      await Promise.resolve();
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('marks the folder you are in and offers the others', async () => {
    const shell = bridge(
      [
        { path: '/Users/san/Work', name: 'Work' },
        { path: '/Users/san/Notes', name: 'Notes' },
      ],
      { path: '/Users/san/Work', name: 'Work' },
    );
    withShell(shell);
    render(<WorkspaceSwitcher />);

    expect(await screen.findByText('现在这个')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '切换' })).toHaveLength(1);
  });

  it('asks the shell for the folder behind the button that was pressed', async () => {
    const switchTo = vi.fn(async (path: string) => ({ path, name: path }));
    withShell(
      bridge(
        [
          { path: '/Users/san/Work', name: 'Work' },
          { path: '/Users/san/Notes', name: 'Notes' },
        ],
        { path: '/Users/san/Work', name: 'Work' },
        switchTo,
      ),
    );
    render(<WorkspaceSwitcher />);

    await userEvent.click(await screen.findByRole('button', { name: '切换' }));

    expect(switchTo).toHaveBeenCalledWith('/Users/san/Notes');
  });

  it('says so when the folder is gone, instead of pretending it moved', async () => {
    const shell = bridge(
      [
        { path: '/Users/san/Work', name: 'Work' },
        { path: '/Volumes/Gone/Notes', name: 'Notes' },
      ],
      { path: '/Users/san/Work', name: 'Work' },
      async () => null,
    );
    withShell(shell);
    render(<WorkspaceSwitcher />);

    await userEvent.click(await screen.findByRole('button', { name: '切换' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      '/Volumes/Gone/Notes 不在了',
    );
  });
});
