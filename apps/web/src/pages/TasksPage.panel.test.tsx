import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { appendJournalEntry, createJournalEntry, resolveJournalBucket } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import TasksPage from './TasksPage';

const workspaceRef = vi.hoisted(() => ({ current: null as Workspace | null }));

vi.mock('@/app/providers/workspace-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/providers/workspace-context')>();
  return {
    ...actual,
    useWorkspace: () => {
      if (workspaceRef.current === null) {
        throw new Error('Test must seed a workspace before rendering.');
      }
      return workspaceRef.current;
    },
  };
});

/** A local moment, for the fixture. */
const at = (year: number, month: number, day: number, hour: number, minute = 0): Date =>
  new Date(year, month - 1, day, hour, minute);

/**
 * Seeds a week bucket holding one task with half an hour already recorded.
 *
 * Copied in shape from the clock tests' own fixture: a task is a checkbox, and
 * its clocks are Org's `:LOGBOOK:` lines indented under it.
 */
const seed = (): void => {
  const bucket = resolveJournalBucket(at(2026, 9, 7, 9), 'weekly');
  const draft = createJournalEntry(
    ['- [ ] 写周报', '  :LOGBOOK:', '  CLOCK: [2026-09-07 Mon 09:00]--[2026-09-07 Mon 09:30] =>  0:30', '  :END:'].join('\n'),
    { id: '2026-09-07-entry', now: at(2026, 9, 7, 9).toISOString() },
  );
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }

  workspaceRef.current = {
    storage: createMemoryStorage({ [bucket.path]: appendJournalEntry('', draft, bucket) }),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: { journalGranularity: 'weekly' },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/tasks?list=all']}>
        <TasksPage />
      </MemoryRouter>
    </CommandProvider>,
  );

afterEach(() => {
  workspaceRef.current = null;
  vi.unstubAllGlobals();
});

describe('the task panel', () => {
  it('opens from the task itself, and holds what a row cannot say', async () => {
    const user = userEvent.setup();
    seed();
    renderPage();

    /*
     * The task's own words are the control (`ADR-0124`): the three things a row
     * cannot say — its dates, what has been spent on it, and the file it was
     * written in — used to be behind a menu that reads like a right-click.
     */
    await user.click(await screen.findByRole('button', { name: '写周报' }));

    const panel = await screen.findByRole('complementary', { name: '任务详情' });
    expect(within(panel).getByRole('heading', { name: '日期' })).toBeInTheDocument();
    expect(within(panel).getByRole('heading', { name: '计时记录' })).toBeInTheDocument();
    expect(within(panel).getByRole('heading', { name: '来源' })).toBeInTheDocument();

    // The dates are the dialog's own fields, read from the file.
    expect(await within(panel).findByRole('button', { name: '计划日：明天' })).toBeInTheDocument();
    // And the clock log is the interval the file records, not a fresh read:
    // Org's own spelling of half an hour, plus the total in the header.
    await waitFor(() => {
      expect(within(panel).getByText('0:30')).toBeInTheDocument();
    });
    expect(within(panel).getByText('已计 0:30')).toBeInTheDocument();
  });

  it('closes from its own control, and the row says whether it is open', async () => {
    const user = userEvent.setup();
    seed();
    renderPage();

    const row = await screen.findByRole('button', { name: '写周报' });
    await user.click(row);
    expect(await screen.findByRole('complementary', { name: '任务详情' })).toBeInTheDocument();
    expect(row).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: '关上任务详情' }));

    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: '任务详情' })).not.toBeInTheDocument();
    });
    expect(row).toHaveAttribute('aria-expanded', 'false');
  });

  it('is put away by Escape, the way the shell’s other surfaces are', async () => {
    const user = userEvent.setup();
    seed();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '写周报' }));
    expect(await screen.findByRole('complementary', { name: '任务详情' })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: '任务详情' })).not.toBeInTheDocument();
    });
  });

  it('keeps the row menu as the way that does not open anything', async () => {
    const user = userEvent.setup();
    seed();
    renderPage();

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));

    // The same three commands, still one deliberate step away (ADR-0029).
    expect(await screen.findByRole('menuitem', { name: '日期…' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '计时记录…' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: '打开源文件' })).toBeInTheDocument();
  });
});
