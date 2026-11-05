import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { Workspace } from '@/app/providers/workspace-context';
import { REMINDER_INTERVAL_MS } from '../hooks/use-agenda-reminders';
import ReminderNotice from './ReminderNotice';

/*
 * The notice asks the real clock what is due, so the fixture is written relative
 * to the machine's today: a promise for a fixed date would be a test that passes
 * on one afternoon a year.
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

/** A task whose promise is today, which is what a reminder is about. */
const dueToday = (): string =>
  ['* TODO 交报告', `  DEADLINE: <${toLocalDay(new Date())}>`].join('\n');

/** A bucket file holding one entry, dated today. */
const todayWith = (content: string): Record<string, string> => {
  const today = toLocalDay(new Date());
  const [year, month, date] = today.split('-').map(Number);
  const at = new Date(year as number, (month as number) - 1, date as number, 9, 0);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry(content, { id: 'reminder-1', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture entry must not be empty.');
  }
  return { [`journal/${year}/${bucket.id}.org`]: appendJournalEntry('', draft, bucket) };
};

/** Points the notice at a workspace. */
const useWorkspaceWith = (
  files: Record<string, string>,
  settings: Workspace['settings'] = { journalGranularity: 'weekly' },
): void => {
  workspaceRef.current = {
    storage: createMemoryStorage(files),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings,
    connectDirectory: async () => false,
    updateSettings: vi.fn(async () => undefined),
  };
};

const renderNotice = () =>
  render(
    <MemoryRouter>
      <ReminderNotice />
    </MemoryRouter>,
  );

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the reminder notice', () => {
  it('says a promise is due today, and where to go and read it', async () => {
    useWorkspaceWith(todayWith(dueToday()));
    renderNotice();

    const notice = await screen.findByRole('complementary', { name: '提醒' });
    expect(notice).toHaveTextContent('交报告');
    expect(notice).toHaveTextContent('今天到期');
    expect(notice).toHaveTextContent('去看看');
    /*
     * A reminder may reserve a strip between the chrome and the work card, but
     * it may not become a desktop corner card over the page: at 1180px the
     * fixed version covered task metadata, note rows and settings controls.
     */
    expect(notice.className).not.toMatch(/(^|\s)(?:lg:)?fixed(?:\s|$)/);
    expect(notice).not.toHaveClass('lg:bottom-4', 'lg:right-4');
    // The persistence promise is a tooltip, not a third sentence competing
    // with the remedy and the dismissal.
    expect(notice).not.toHaveTextContent('关掉窗口就不再提醒');
    expect(screen.getByRole('button', { name: '知道了' })).toHaveAttribute(
      'title',
      '关掉窗口就不再提醒',
    );
    // The link is the application's address for the entry, not a guess.
    expect(notice.querySelector('a')?.getAttribute('href')).toContain('/timeline?entry=');
  });

  it('stops saying it once the user is done with it', async () => {
    const user = userEvent.setup();
    useWorkspaceWith(todayWith(dueToday()));
    renderNotice();

    await screen.findByRole('complementary', { name: '提醒' });
    await user.click(screen.getByRole('button', { name: '知道了' }));
    expect(screen.queryByRole('complementary', { name: '提醒' })).not.toBeInTheDocument();
  });

  it('does not bring it back on the next look', async () => {
    /*
     * The tick is what makes a notice a reminder rather than a banner, so the
     * one thing it must never do is say the same thing twice.
     */
    vi.useFakeTimers({ shouldAdvanceTime: true });
    useWorkspaceWith(todayWith(dueToday()));
    renderNotice();

    await screen.findByRole('complementary', { name: '提醒' });
    await act(async () => {
      screen.getByRole('button', { name: '知道了' }).click();
    });
    await act(async () => {
      vi.advanceTimersByTime(REMINDER_INTERVAL_MS + 1000);
    });

    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: '提醒' })).not.toBeInTheDocument();
    });
  });

  it('says nothing at all when the workspace asked it not to', async () => {
    useWorkspaceWith(todayWith(dueToday()), {
      journalGranularity: 'weekly',
      remindDueItems: false,
    });
    renderNotice();

    // Waiting for the read to have happened before concluding it said nothing.
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('complementary', { name: '提醒' })).not.toBeInTheDocument();
  });
});
