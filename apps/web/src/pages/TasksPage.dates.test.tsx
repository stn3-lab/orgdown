import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import TasksPage from './TasksPage';

/*
 * Dating a task is a write into the file it was written in, so these tests read
 * the files back: a planning line where Org keeps one, and nothing else moved.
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

/** A day relative to the machine's today, so the fixtures mean the same tomorrow. */
const dayOffset = (offset: number): string => {
  const date = new Date(`${toLocalDay(new Date())}T00:00:00`);
  date.setDate(date.getDate() + offset);
  return toLocalDay(date);
};

/** Builds a bucket file holding one entry. */
const bucketTextFor = (day: string, content: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(new Date(year, month - 1, date, 9), 'weekly');
  const draft = createJournalEntry(content, {
    id: `${day}-entry`,
    now: new Date(year, month - 1, date, 9).toISOString(),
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

/** Where the router is, for the test about opening the source file. */
const locationRef = { pathname: '', search: '' };

const LocationProbe = () => {
  const location = useLocation();
  locationRef.pathname = location.pathname;
  locationRef.search = location.search;
  return null;
};

const renderPage = () =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={['/tasks?list=all']}>
        <LocationProbe />
        <TasksPage />
      </MemoryRouter>
    </CommandProvider>,
  );

/** Opens a row's overflow menu. */
const openRowMenu = async (
  user: ReturnType<typeof userEvent.setup>,
  text: string,
): Promise<void> => {
  await user.click(await screen.findByRole('button', { name: `更多：${text}` }));
};

/** The file text of the journal, joined. */
const journalText = async (): Promise<string> => {
  const storage = workspaceRef.current?.storage;
  if (storage === undefined) {
    return '';
  }
  const paths = await storage.list('journal');
  const texts = await Promise.all(paths.map(async (path) => (await storage.readText(path)) ?? ''));
  return texts.join('\n');
};

describe('dating a task from its row', () => {
  it('writes a deadline under the headline that owns it', async () => {
    const user = userEvent.setup();
    const tomorrow = dayOffset(1);
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(
        dayOffset(-3),
        '* TODO write the report\n  some prose',
      ),
    });
    renderPage();

    await openRowMenu(user, 'write the report');
    await user.click(await screen.findByRole('menuitem', { name: '日期…' }));
    await user.click(await screen.findByRole('button', { name: '截止日：明天' }));

    /*
     * The date is Org's own planning line, directly under the heading, and the
     * rest of the block is untouched.
     */
    await waitFor(async () => expect(await journalText()).toContain('DEADLINE: <'));
    const text = await journalText();
    expect(text).toContain(`DEADLINE: <${tomorrow}`);
    expect(text).toContain('some prose');
  });

  it('says that a checkbox is dated by its block, and writes it there', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(dayOffset(-3), '- [ ] collect the numbers'),
    });
    renderPage();

    await openRowMenu(user, 'collect the numbers');
    await user.click(await screen.findByRole('menuitem', { name: '日期…' }));

    // The warning matters more than the widget: this write moves a whole block.
    const dialog = await screen.findByRole('dialog', {
      name: '日期：collect the numbers',
    });
    expect(within(dialog).getByText('作用范围')).toBeInTheDocument();
    expect(within(dialog).getByText('整块标题')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '计划日：今天' }));

    await waitFor(async () => expect(await journalText()).toContain('SCHEDULED: <'));
    expect(await journalText()).toContain(`${dayOffset(0)} `);
  });

  it('clears a date and leaves the other one on the line', async () => {
    const user = userEvent.setup();
    const scheduled = dayOffset(2);
    const deadline = dayOffset(5);
    useWorkspaceWith({
      'notes/plan.org': [
        '#+TITLE: Plan',
        '',
        '* TODO write the report',
        `  SCHEDULED: <${scheduled} Fri> DEADLINE: <${deadline} Mon>`,
        '',
      ].join('\n'),
    });
    renderPage();

    await openRowMenu(user, 'write the report');
    await user.click(await screen.findByRole('menuitem', { name: '日期…' }));
    await user.click(await screen.findByRole('button', { name: '清除计划日' }));

    await waitFor(async () =>
      expect(await workspaceRef.current?.storage.readText('notes/plan.org')).not.toContain(
        'SCHEDULED:',
      ),
    );
    await expect(
      workspaceRef.current?.storage.readText('notes/plan.org'),
    ).resolves.toContain(`DEADLINE: <${deadline}`);
  });

  it('opens the file a task was written in', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(dayOffset(-3), '- [ ] collect the numbers'),
    });
    renderPage();

    await openRowMenu(user, 'collect the numbers');
    await user.click(await screen.findByRole('menuitem', { name: '打开源文件' }));

    await waitFor(() => expect(locationRef.pathname).toBe('/timeline'));
    expect(locationRef.search).toContain('entry=');
  });

  it('shows what a task\u2019s dates already are', async () => {
    const user = userEvent.setup();
    const deadline = dayOffset(4);
    useWorkspaceWith({
      'notes/plan.org': [
        '#+TITLE: Plan',
        '',
        '* TODO write the report',
        `  DEADLINE: <${deadline} Mon>`,
        '',
      ].join('\n'),
    });
    renderPage();

    await openRowMenu(user, 'write the report');
    await user.click(await screen.findByRole('menuitem', { name: '日期…' }));

    const dialog = await screen.findByRole('dialog', { name: '日期：write the report' });
    expect(within(dialog).getByLabelText('截止日', { selector: 'input' })).toHaveValue(deadline);
  });
});
