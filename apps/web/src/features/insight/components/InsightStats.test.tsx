import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import {
  appendJournalEntry,
  createJournalEntry,
  formatClockStamp,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import InsightStats from './InsightStats';

// Every figure is counted from the files, so these tests point the section at a
// workspace and read the numbers it drew — not a fixture object it kept.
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
 * Points the section at a workspace seeded with the given files.
 * @param files - Workspace files by path.
 * @returns The storage, for assertions.
 */
const useWorkspaceWith = (files: Record<string, string>) => {
  const storage = createMemoryStorage(files);
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
  return storage;
};

const renderStats = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/insight']}>
        <InsightStats />
      </MemoryRouter>
    </CommandProvider>,
  );

describe('InsightStats', () => {
  it('opens with the week it names, counted from the files', async () => {
    /*
     * `ADR-0284`: the row above the calendar is about *this* week whatever size
     * the calendar is drawing, and every number in it is read rather than kept —
     * the records from the journal, the minutes from the `CLOCK:` lines, the
     * promises from the deadlines.
     */
    const now = new Date();
    now.setHours(9, 0, 0, 0);
    const bucket = resolveJournalBucket(now, 'weekly');
    const draft = createJournalEntry('写在这一周的一条', {
      id: 'week-record',
      now: now.toISOString(),
    });
    if (draft === null) {
      throw new Error('Fixture content must not be empty.');
    }
    const today = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const year = now.getFullYear();

    useWorkspaceWith({
      [bucket.path]: appendJournalEntry('', draft, bucket),
      'notes/week.org': [
        '#+TITLE: Week',
        '',
        '* TODO 写周报',
        `  DEADLINE: <${String(year)}-${today} Thu>`,
        '  :LOGBOOK:',
        `  CLOCK: ${formatClockStamp(new Date(now))}--${formatClockStamp(new Date(now.getTime() + 30 * 60_000))} => 0:30`,
        '  :END:',
        '',
      ].join('\n'),
    });
    renderStats();

    const row = await screen.findByRole('group', { name: '本周' });
    expect(await within(row).findByText('1')).toBeInTheDocument();
    expect(within(row).getByText('随记')).toBeInTheDocument();
    expect(within(row).getByText('30 分')).toBeInTheDocument();
    expect(within(row).getByText('0/1')).toBeInTheDocument();
  });

  it('draws no proposal or revisit block from the merged-away readings', async () => {
    useWorkspaceWith({});
    renderStats();

    // The week's row is the page's opening whether or not anything was written.
    await screen.findByRole('group', { name: '本周' });
    for (const gone of ['值得重温', '还没有名字的主题', '该重看的文稿', '还没用过']) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument();
    }
  });

  it('says what a first record will do instead of drawing empty statistics', async () => {
    useWorkspaceWith({
      'notes/one.org': '#+TITLE: One\n\n* TODO first\nthe body\n',
    });
    renderStats();

    expect(
      await screen.findByText('还没有记录。写下第一条，这里就会有第一格。'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '累计' })).not.toBeInTheDocument();
  });
});
