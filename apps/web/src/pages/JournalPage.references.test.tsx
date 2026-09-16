import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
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
 * Builds a bucket file holding one entry.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param content - Entry content.
 * @param id - Entry identifier.
 * @returns The path and the file contents.
 */
const bucketWith = (day: string, content: string, id: string) => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year, month - 1, date, 9, 0);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry(content, { id, now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return { path: bucket.path, text: appendJournalEntry('', draft, bucket) };
};

/**
 * Seeds a workspace whose newest entry points into an older one.
 * @param content - Content of the newest entry.
 * @returns Nothing; the workspace is installed for the page to read.
 */
const seed = (content: string): void => {
  const oldest = bucketWith('2026-01-05', 'the original thought', 'older-entry');
  const files: Record<string, string> = { [oldest.path]: oldest.text };

  // Enough buckets that the target falls outside the first page of the
  // waterfall, which is the case a link has to cope with.
  for (const day of ['2026-01-12', '2026-01-19', '2026-01-26', '2026-02-02']) {
    const filler = bucketWith(day, `filler for ${day}`, `filler-${day}`);
    files[filler.path] = filler.text;
  }
  const newest = bucketWith('2026-02-09', content, 'newest-entry');
  files[newest.path] = newest.text;
  files['notes/reading.org'] = '#+TITLE: Reading notes\n\nwhat I kept\n';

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

const renderApp = () =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<JournalPage />} />
            <Route path="/timeline" element={<JournalPage />} />
            <Route path="/notes/:slug" element={<NotePage />} />
          </Routes>
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

describe('references written in an entry', () => {
  it('opens a note the entry points at', async () => {
    seed('as noted in [[orgdown://note/reading][Reading notes]]');
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: 'Reading notes' }));

    expect(await screen.findByRole('heading', { name: 'Reading notes' })).toBeInTheDocument();
  });

  it('brings an entry back into view, however far down it lives', async () => {
    seed('see [[orgdown://journal/older-entry][the original]]');
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: 'the original' }));

    // The target is in the oldest bucket, outside the first page; the page grows
    // to include it and marks it.
    await waitFor(() => {
      expect(document.querySelector('[data-entry-id="older-entry"]')).toHaveAttribute(
        'data-highlighted',
        'true',
      );
    });
    expect(await screen.findByText('the original thought')).toBeInTheDocument();
  });

  it('says so when the target is gone', async () => {
    seed('see [[orgdown://journal/deleted-entry][a deleted thought]]');
    const user = userEvent.setup();
    renderApp();

    await user.click(await screen.findByRole('button', { name: 'a deleted thought' }));

    expect(await screen.findByRole('status')).toHaveTextContent('这条记录已经不在了');
  });

  it('sends a web link to a new tab rather than into the app', async () => {
    seed('source [[https://example.com][example]]');
    renderApp();

    const link = await screen.findByRole('link', { name: 'example' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('target', '_blank');
  });
});
