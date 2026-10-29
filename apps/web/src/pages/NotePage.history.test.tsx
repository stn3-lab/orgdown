import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import { withSnapshots } from '@/shared/lib/workspace/snapshot-storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import NotePage from './NotePage';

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

/**
 * Seeds a versioned workspace.
 * @param body - Body of the note that is already on disk, or `null` for none.
 * @returns The carrier, so a test can write the next version itself.
 */
const seed = (body: string | null): StoragePort => {
  const initial = body === null ? {} : { 'notes/plan.org': `#+TITLE: Plan\n\n${body}\n` };
  const storage = withSnapshots(createMemoryStorage(initial));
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

const renderApp = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/notes/plan']}>
        <Routes>
          <Route path="/notes/:slug" element={<NotePage />} />
        </Routes>
      </MemoryRouter>
    </CommandProvider>,
  );

describe('going back to an earlier version', () => {
  it('shows what changed, and puts a version back through the ordinary write', async () => {
    const storage = seed('第一版');

    // One save, so there is something to go back to.
    await storage.writeText(
      'notes/plan.org',
      '#+TITLE: Plan\n\n第二版，改了很多\n',
    );
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: '更多文稿操作' }));
    await user.click(await screen.findByRole('menuitem', { name: '历史版本' }));

    // The version is shown against the note as it is, so the choice is about
    // content rather than about a timestamp.
    const versions = await screen.findByRole('list', { name: '版本' });
    await waitFor(() => {
      expect(versions.querySelectorAll('li').length).toBeGreaterThan(0);
    });
    // Scoped to the dialog: the note behind it is showing the current text.
    const preview = within(screen.getByRole('dialog'));
    expect(preview.getByText('第一版')).toBeInTheDocument();
    expect(preview.getByText('第二版，改了很多')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '恢复这一版' }));

    await waitFor(async () => {
      await expect(storage.readText('notes/plan.org')).resolves.toContain('第一版');
    });
    // Restoring is a write like any other, so it can be undone.
    expect(await screen.findByLabelText('文稿正文')).toBeInTheDocument();
  });

  it('says so when there is nothing to go back to', async () => {
    // Nothing on disk yet: the first write of a document has nothing before it.
    const storage = seed(null);
    await storage.writeText('notes/plan.org', '#+TITLE: Plan\n\n只有这一版\n');
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: '更多文稿操作' }));
    await user.click(await screen.findByRole('menuitem', { name: '历史版本' }));

    // The first write of a document has no earlier version, and an empty one
    // would be a version nobody wrote.
    expect(await screen.findByText(/还没有历史版本/)).toBeInTheDocument();
  });
});
