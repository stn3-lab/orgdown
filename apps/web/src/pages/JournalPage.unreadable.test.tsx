import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';

/*
 * The Inbox is a view over a directory, and a view that cannot read a file has
 * to say so (`ADR-0188`). The file that started it is a leftover
 * `journal/2026/scratch.org`: it is not a bucket, so nothing shows it, and
 * before this rule nothing mentioned it either.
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

/** One readable entry, so the page is a timeline and not the empty state. */
const bucketText = (): string => {
  const at = new Date(2026, 8, 7, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const entry = createJournalEntry('写在页面里的一条', { id: 'entry-1', now: at.toISOString() });
  if (entry === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return appendJournalEntry('', entry, bucket);
};

const renderWith = (files: Record<string, string>) => {
  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };

  return render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );
};

describe('the timeline and the files it cannot read', () => {
  it('names a file in journal/ that no view shows', async () => {
    renderWith({
      'journal/2026/2026-09-07.org': bucketText(),
      'journal/2026/scratch.org': '#+TITLE: scratch\n* 一些随手写下的东西\n',
      'journal/attachments/voice.m4a': 'not really audio',
    });

    await screen.findByText('写在页面里的一条');
    expect(await screen.findByRole('status')).toHaveTextContent(
      '日记目录里还有 1 个文件这里读不了：journal/2026/scratch.org',
    );
    // The attachment is read, by its own surfaces: it is not part of the sentence.
    expect(screen.getByRole('status')).not.toHaveTextContent('voice.m4a');
  });

  it('says nothing when every file is readable', async () => {
    renderWith({ 'journal/2026/2026-09-07.org': bucketText() });

    await screen.findByText('写在页面里的一条');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
