import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  formatClockStamp,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import TasksPage from './TasksPage';

/*
 * Time records live in the files a task was written in, so these tests point the
 * page at a workspace that already holds some and then read the files back: what
 * a clock wrote is the only thing there is to check.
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

/** A local moment, for fixtures and for talking about them. */
const at = (year: number, month: number, day: number, hour: number, minute = 0): Date =>
  new Date(year, month - 1, day, hour, minute);

/**
 * Builds a bucket file holding one entry.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param content - Entry content.
 * @returns The file contents.
 */
const bucketTextFor = (day: string, content: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(at(year, month, date, 9), 'weekly');
  const draft = createJournalEntry(content, {
    id: `${day}-entry`,
    now: at(year, month, date, 9).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture entry must not be empty.');
  }
  return appendJournalEntry('', draft, bucket);
};

/**
 * Points the page at a workspace seeded with the given files.
 * @param files - Workspace files by path.
 */
const useWorkspaceWith = (files: Record<string, string>): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
};

/** Every file of the workspace, so a test can look at all of them at once. */
const filesText = async (): Promise<string> => {
  const storage = workspaceRef.current?.storage;
  if (storage === undefined) {
    return '';
  }
  const paths = [...(await storage.list('journal')), ...(await storage.list('notes'))];
  const texts = await Promise.all(paths.map(async (path) => (await storage.readText(path)) ?? ''));
  return texts.join('\n');
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/tasks?list=all']}>
        <TasksPage />
      </MemoryRouter>
    </CommandProvider>,
  );

/** A logbook holding the given clock lines, written under a task. */
const logbookFor = (task: string, clocks: readonly string[]): string =>
  [
    `- [ ] ${task}`,
    '  :LOGBOOK:',
    ...clocks.map((clock) => `  ${clock}`),
    '  :END:',
  ].join('\n');

describe('TasksPage clocks', () => {
  it('shows a parent its subtree total beside its own time', async () => {
    /*
     * A child headline is a task of its own, so the parent's own minute count
     * is not the answer to "how long did this workstream take" (`ADR-0189`).
     * Both numbers appear: dropping the row's own number would make the clock
     * control's total unreadable.
     */
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(
        '2026-09-07',
        [
          '* TODO 调研',
          '  :LOGBOOK:',
          '  CLOCK: [2026-09-07 Mon 09:00]--[2026-09-07 Mon 09:30] => 0:30',
          '  :END:',
          '** TODO 读论文',
          '   :LOGBOOK:',
          '   CLOCK: [2026-09-07 Mon 10:00]--[2026-09-07 Mon 11:00] => 1:00',
          '   :END:',
        ].join('\n'),
      ),
    });
    renderPage();

    const row = (await screen.findByText('调研')).closest('li');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText('0:30')).toBeInTheDocument();
    expect(within(row as HTMLElement).getByText('（含子任务 1:30）')).toBeInTheDocument();

    // The child row is a leaf: nothing more to say than its own hour.
    const child = (await screen.findByText('读论文')).closest('li');
    expect(within(child as HTMLElement).getByText('1:00')).toBeInTheDocument();
    expect(within(child as HTMLElement).queryByText(/含子任务/u)).not.toBeInTheDocument();
  });

  it('shows a note task\'s recorded interval in its panel', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/调研.org': [
        '#+TITLE: 调研',
        '',
        '* TODO 调研报告',
        '  :LOGBOOK:',
        '  CLOCK: [2026-09-07 Mon 09:00]--[2026-09-07 Mon 09:30] => 0:30',
        '  :END:',
      ].join('\n'),
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: '调研报告' }));
    const panel = await screen.findByRole('complementary', { name: '任务详情' });

    // The list knows the total; the panel reads the file for the lines behind it.
    expect(within(panel).getByText('已计 0:30')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        (panel.querySelector('input[type="datetime-local"]') as HTMLInputElement | null)?.value,
      ).toBe('2026-09-07T09:00'),
    );
  });

  it('starts a clock on a task, writing it into the file the task came from', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor('2026-09-07', '- [ ] write the report'),
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: '开始计时：write the report' }));

    /*
     * Org's own form, in the entry's logbook: the interval belongs to the task
     * and to the file rather than to this application (`ADR-0028`).
     */
    await waitFor(async () => expect(await filesText()).toContain(':LOGBOOK:'));
    const text = await filesText();
    expect(text).toMatch(/CLOCK: \[\d{4}-\d{2}-\d{2} \w{3} \d{2}:\d{2}\]/);
    // A running clock has no end, which is what makes "it is running" readable
    // from the file alone.
    expect(text).not.toContain('--');
  });

  it('stops the clock it started, and writes the duration Org writes', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor('2026-09-07', '- [ ] write the report'),
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: '开始计时：write the report' }));
    await user.click(await screen.findByRole('button', { name: '停止计时：write the report' }));

    await waitFor(async () => expect(await filesText()).toContain('--['));
    expect(await filesText()).toMatch(/=> \d+:\d{2}/);
  });

  it('stops the previous clock when another task is started, wherever it lives', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor('2026-09-07', '- [ ] first thing'),
      'notes/plan.org': ['#+TITLE: Plan', '', '- [ ] second thing', ''].join('\n'),
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: '开始计时：first thing' }));
    // The same row's control flipping is what says the page has read the running
    // clock back out of the file.
    await screen.findByRole('button', { name: '停止计时：first thing' });

    await user.click(screen.getByRole('button', { name: '开始计时：second thing' }));

    // One clock at a time (`F-TPM-007` AC1.3): the first interval is closed and
    // the second is the one that is running.
    await waitFor(async () => {
      const clocks = (await filesText())
        .split('\n')
        .filter((line) => line.includes('CLOCK:'));
      expect(clocks).toHaveLength(2);
      expect(clocks[0]).toContain('--[');
      expect(clocks[1]).not.toContain('--');
    });
  });

  it('shows what a task has recorded, read from its logbook', async () => {
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(
        '2026-09-07',
        logbookFor('write the report', [
          `CLOCK: ${formatClockStamp(at(2026, 9, 7, 9, 30))}--${formatClockStamp(
            at(2026, 9, 7, 10, 45),
          )} => 1:15`,
        ]),
      ),
    });
    renderPage();

    const row = (await screen.findByText('write the report')).closest('li');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText('1:15')).toBeInTheDocument();
  });

  it('asks about a clock left running long ago instead of closing it', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(
        '2026-09-07',
        logbookFor('write the report', [
          `CLOCK: ${formatClockStamp(new Date(Date.now() - 20 * 60 * 60_000))}`,
        ]),
      ),
    });
    renderPage();

    /*
     * Emacs retrieves an incomplete clock and prompts about it; a clock that is
     * still running is never closed behind the user's back (`ADR-0028`).
     */
    const question = await screen.findByRole('status');
    expect(question).toHaveTextContent('write the report');
    expect(within(question).getByRole('button', { name: '结束于现在' })).toBeInTheDocument();
    expect(within(question).getByRole('button', { name: '丢弃这条计时' })).toBeInTheDocument();

    await user.click(within(question).getByRole('button', { name: '丢弃这条计时' }));

    await waitFor(async () => expect(await filesText()).not.toContain('CLOCK:'));
  });

  it('leaves a clock that is merely young alone', async () => {
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(
        '2026-09-07',
        logbookFor('write the report', [
          `CLOCK: ${formatClockStamp(new Date(Date.now() - 5 * 60_000))}`,
        ]),
      ),
    });
    renderPage();

    await screen.findByRole('button', { name: '停止计时：write the report' });

    // Nothing to ask about: the user may still be working on it.
    expect(screen.queryByText(/还开着：/)).not.toBeInTheDocument();
  });
});
