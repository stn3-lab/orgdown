import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import { SettingsDialogProvider } from '@/features/journal-settings/store/SettingsDialogProvider';
import JournalPage from './JournalPage';

/*
 * A view is a question somebody asks often, and how its answers are **read** is
 * part of the question (`F-OE-014`, `ADR-0117`): 「还没处理」 wants the oldest
 * first and a coarser calendar, a topic view wants titles. This file seeds two
 * entries and opens a view that asks for both.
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

/**
 * Seeds two entries: one in March, one in April.
 *
 * @param settings - Workspace settings, for the view under test.
 * @returns The storage.
 */
const seed = (settings: Partial<Workspace['settings']> = {}): Workspace['storage'] => {
  /** One entry, written the way the application writes them. */
  const write = (title: string, at: Date): { readonly path: string; readonly text: string } => {
    const bucket = resolveJournalBucket(at, 'weekly');
    const draft = createJournalEntry(title, { id: title, now: at.toISOString() });
    if (draft === null) {
      throw new Error('Fixture entry must not be empty.');
    }
    return { path: bucket.path, text: appendJournalEntry('', draft, bucket) };
  };

  const older = write('三月就写下了', new Date(2026, 2, 3, 9, 0));
  const newer = write('四月才补上', new Date(2026, 3, 6, 18, 30));
  const storage = createMemoryStorage({
    [older.path]: older.text,
    [newer.path]: newer.text,
  });
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', ...settings },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

const renderPage = (entry = '/?q=in%3Ajournal') =>
  render(
    <CommandProvider>
      <SettingsDialogProvider>
        <MemoryRouter initialEntries={[entry]}>
          <JournalPage />
        </MemoryRouter>
      </SettingsDialogProvider>
    </CommandProvider>,
  );

/** The entries on screen, in the order they are drawn. */
const shown = (): readonly string[] =>
  [...document.querySelectorAll('[data-entry-id]')].map((card) => card.textContent ?? '');

describe('a view’s own order and sections', () => {
  it('reads the view the way the view was saved', async () => {
    seed({
      savedQueries: [{ name: '还没处理', query: 'in:journal', sort: 'oldest', group: 'month' }],
    });
    renderPage();

    await screen.findByText(/三月就写下了/);

    /*
     * Oldest first, and one section per month: the two entries were written two
     * months apart, so both answers are visible in one screen.
     */
    await waitFor(() => {
      const cards = shown();
      expect(cards[0]).toContain('三月就写下了');
      expect(cards[1]).toContain('四月才补上');
    });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent ?? '');
    expect(headings.some((heading) => heading.includes('2026年3月'))).toBe(true);
    expect(headings.some((heading) => heading.includes('2026年4月'))).toBe(true);
  });

  it('keeps the workspace’s habit when the view says nothing', async () => {
    seed({
      savedQueries: [{ name: '还没处理', query: 'in:journal' }],
      groupEntriesBy: 'day',
    });
    renderPage();

    await screen.findByText(/三月就写下了/);

    // No order asked for: the order the files are in, newest bucket first.
    await waitFor(() => {
      const cards = shown();
      expect(cards[0]).toContain('四月才补上');
      expect(cards[1]).toContain('三月就写下了');
    });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent ?? '');
    expect(headings.some((heading) => heading.includes('2026年4月6日'))).toBe(true);
  });
});
