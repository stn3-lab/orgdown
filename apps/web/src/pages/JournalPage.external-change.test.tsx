import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import { markWorkspaceChanged } from '@/app/providers/use-workspace-repositories';
import JournalPage from './JournalPage';

/*
 * The workspace is plain text, and other programs write it (`F-DP-005`). This
 * file is about the half of that promise a user actually sees: the change
 * reaches the stream, not just the sidebar's counts.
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

/** Builds a one-entry bucket file for a day. */
const bucketTextFor = (day: string, content: string, id: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year, month - 1, date, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const entry = createJournalEntry(content, { id, now: at.toISOString() });
  if (entry === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return appendJournalEntry('', entry, bucket);
};

/** Points the page at a workspace holding one entry. */
const seed = (): StoragePort => {
  const storage = createMemoryStorage({
    'journal/2026/2026-09-07.org': bucketTextFor('2026-09-07', '写在自己页面里的一条', 'entry-1'),
  });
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
      <SettingsDialogProvider>
        <MemoryRouter>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

describe('a workspace written by another program', () => {
  it('shows the entry without a reload', async () => {
    const storage = seed();
    renderPage();
    await screen.findByText('写在自己页面里的一条');

    // Emacs saves a new bucket, and the watcher notices the file changed.
    await storage.writeText(
      'journal/2026/2026-09-14.org',
      bucketTextFor('2026-09-14', '在 Emacs 里写的一条', 'entry-2'),
    );
    act(() => markWorkspaceChanged(storage));

    expect(await screen.findByText('在 Emacs 里写的一条')).toBeInTheDocument();
  });

  it('drops an entry another program deleted', async () => {
    const storage = seed();
    renderPage();
    await screen.findByText('写在自己页面里的一条');

    await storage.remove('journal/2026/2026-09-07.org');
    act(() => markWorkspaceChanged(storage));

    // The file is the truth, and it is gone (`ADR-0002`).
    await screen.findByText(/还没有记录|今天还没有/);
  });
});
