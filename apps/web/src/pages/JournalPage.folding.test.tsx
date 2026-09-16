import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
 * Folding only makes sense for a day the user is not writing in, and the
 * composer always captures *now*. Rather than fake the clock, this file seeds a
 * workspace that already holds a past day and points the page at it.
 */
const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/app/providers/workspace-context')>();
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
 * Builds a bucket file holding entries captured on one day.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param times - Local `HH:mm` values, oldest first.
 * @returns The file contents.
 */
const bucketTextFor = (day: string, times: readonly string[]): string => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(new Date(year, month - 1, date), 'weekly');
  let text = '';
  for (const time of times) {
    const [hour, minute] = time.split(':').map(Number);
    const draft = createJournalEntry(`note at ${time}`, {
      id: `${day}-${time}`,
      now: new Date(year, month - 1, date, hour, minute).toISOString(),
    });
    if (draft === null) {
      throw new Error('Fixture entry must not be empty.');
    }
    text = appendJournalEntry(text, draft, bucket);
  }
  return text;
};

/**
 * Points the page at a workspace seeded with the given files.
 * @param files - Workspace files by path.
 * @param settings - Workspace settings to override.
 */
const useWorkspaceWith = async (
  files: Record<string, string>,
  settings: Partial<Workspace['settings']> = {},
): Promise<void> => {
  const storage = createMemoryStorage(files);
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly', ...settings },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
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

describe('JournalPage folding', () => {
  it('folds a past day away and still says what it holds', async () => {
    const user = userEvent.setup();
    await useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', ['09:15', '21:40']),
    });
    renderPage();

    // Matched by name as well as state: other controls on the page (the export
    // menu) also report whether they are expanded.
    const heading = await screen.findByRole('button', {
      expanded: true,
      name: /2026年1月5日/,
    });
    expect(heading).toHaveTextContent('2026年1月5日 周一');
    expect(screen.getByText('note at 09:15')).toBeInTheDocument();

    await user.click(heading);

    // Folded, but the section still describes itself.
    await waitFor(() => expect(screen.queryByText('note at 09:15')).not.toBeInTheDocument());
    expect(
      screen.getByRole('button', { expanded: false, name: /2026年1月5日 周一/ }),
    ).toHaveTextContent('2 条 · 09:15–21:40');
  });

  it('unfolds the day again', async () => {
    const user = userEvent.setup();
    await useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', ['09:15']),
    });
    renderPage();

    const heading = await screen.findByRole('button', { expanded: true, name: /2026年1月5日/ });
    await user.click(heading);
    await user.click(
      await screen.findByRole('button', { expanded: false, name: /2026年1月5日/ }),
    );

    expect(await screen.findByText('note at 09:15')).toBeInTheDocument();
  });

  it('folds every past day from the command palette', async () => {
    const user = userEvent.setup();
    await useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', ['09:15']),
      'journal/2026/2026-01-12.org': bucketTextFor('2026-01-12', ['10:00']),
    });
    renderPage();

    const dayHeadings = { expanded: true, name: /年.*月.*日/ } as const;
    expect(await screen.findAllByRole('button', { ...dayHeadings })).toHaveLength(2);

    await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
    const paletteSearch = await screen.findByLabelText('搜索命令');
    await user.type(paletteSearch, '折叠所有过往日期');
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(screen.queryByRole('button', { ...dayHeadings })).not.toBeInTheDocument();
    });
    expect(screen.getAllByRole('button', { ...dayHeadings, expanded: false })).toHaveLength(2);
  });

  it('reads the stream by month when the workspace asks for it', async () => {
    await useWorkspaceWith(
      {
        'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', ['09:15']),
        'journal/2026/2026-01-12.org': bucketTextFor('2026-01-12', ['10:00']),
      },
      { groupEntriesBy: 'month' },
    );
    renderPage();

    /*
     * One section for the month, holding both days' entries. The toggle is
     * matched by its expanded state as well: the navigation rail names the same
     * days in its marks, and it is not a section heading.
     */
    const heading = await screen.findByRole('button', { expanded: true, name: /2026年1月/ });
    expect(heading).toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { expanded: true, name: /2026年\d+月/ }),
    ).toHaveLength(1);
    expect(screen.getByText('note at 09:15')).toBeInTheDocument();
    expect(screen.getByText('note at 10:00')).toBeInTheDocument();
  });
});
