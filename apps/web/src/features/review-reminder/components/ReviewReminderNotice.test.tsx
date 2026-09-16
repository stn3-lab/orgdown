import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  appendJournalEntry,
  createJournalEntry,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { Workspace } from '@/app/providers/workspace-context';
import ReminderNotice from '@/features/agenda-reminders/components/ReminderNotice';
import { REMINDERS_FILE } from '../model/reminder-memory';

/*
 * The notice asks the real clock, so the schedule is written for *now* rather
 * than for a fixed day: a fixture pinned to a date would be a test that passes
 * one evening a week.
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

/** Points the notice at a workspace that asked to be nudged now. */
const scheduleNow = (): Workspace['storage'] => {
  const now = new Date();
  const storage = createMemoryStorage({});
  workspaceRef.current = {
    storage,
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: {
      journalGranularity: 'weekly',
      reviewReminder: { weekday: now.getDay(), hour: now.getHours() },
    },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
  return storage;
};

/** Points the notice at a workspace that asked for nothing. */
const noSchedule = (): void => {
  workspaceRef.current = {
    ...(workspaceRef.current as Workspace),
    settings: { journalGranularity: 'weekly', reviewReminder: null },
  };
};


/** A bucket file holding one headline task, finished the given days ago. */
const finishedDaysAgo = (days: number): Record<string, string> => {
  const today = toLocalDay(new Date());
  const [year, month, date] = today.split('-').map(Number);
  const closed = new Date(year as number, (month as number) - 1, (date as number) - days, 18, 0);
  const closedDay = toLocalDay(closed);
  const at = new Date(year as number, (month as number) - 1, date as number, 9, 0);
  const bucket = resolveJournalBucket(at, 'weekly');
  const content = `* DONE 交报告\n  CLOSED: [${closedDay} Thu 18:00]\n  结论写在了回顾里。`;
  const draft = createJournalEntry(content, { id: 'finished', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return { [`journal/${year}/${bucket.id}.org`]: appendJournalEntry('', draft, bucket) };
};

/** Points the notice at a workspace that asked for reminders, with a settled task. */
const withSettledTask = (days: number): void => {
  const now = new Date();
  workspaceRef.current = {
    storage: createMemoryStorage(finishedDaysAgo(days)),
    status: 'memory',
    isSovereign: false,
    canConnectDirectory: false,
    settings: {
      journalGranularity: 'weekly',
      // Asked for, so the task nudge is allowed to speak at all.
      reviewReminder: { weekday: now.getDay(), hour: now.getHours() },
    },
    connectDirectory: async () => false,
    updateSettings: async () => undefined,
  };
};

const renderNotice = () =>
  render(
    <MemoryRouter>
      <ReminderNotice />
    </MemoryRouter>,
  );

describe('the review nudge', () => {
  it('offers the week’s review when the workspace asked for one', async () => {
    scheduleNow();
    renderNotice();

    /*
     * The review is the one thing in the journal nobody remembers to do, so the
     * nudge names it and leads to it: the address carries the request, because
     * the notice can appear on any page.
     */
    expect(await screen.findByText('该做这一周的回顾了')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '开始回顾' })).toHaveAttribute(
      'href',
      '/timeline?review=week',
    );
    /*
     * The promise the notice makes about itself has to be true: a review
     * occurrence is remembered **beside the workspace** (`ADR-0165`), so
     * closing the window is no longer what decides whether it comes back.
     */
    expect(screen.getByText('这一次说过就不再提')).toBeInTheDocument();
  });

  it('is quiet when the workspace asked for nothing', async () => {
    noSchedule();
    renderNotice();

    await waitFor(() => {
      expect(screen.queryByText('该做这一周的回顾了')).not.toBeInTheDocument();
    });
  });

  it('offers a look back at a task that has had a week to settle', async () => {
    /*
     * `F-LR-003` US3.2: finishing something is not the moment to review it. The
     * fixture is written relative to today because the rule is about days
     * between dates, and a fixed date would pass once a week.
     */
    withSettledTask(8);
    renderNotice();

    expect(await screen.findByText('交报告')).toBeInTheDocument();
    expect(screen.getByText('这件事做完了')).toBeInTheDocument();
    expect(screen.getByText(/完成于/u)).toBeInTheDocument();
    // The review is of the document it lives in, which is where what came of it
    // would be written.
    expect(screen.getByRole('link', { name: '开始回顾' })).toHaveAttribute(
      'href',
      expect.stringContaining('/timeline?review=task&kind=journal&id='),
    );
  });

  it('waits a week before offering it', async () => {
    withSettledTask(2);
    renderNotice();

    // The schedule nudge is due (it was set for this hour), so the notice is on
    // screen — but it is not about the task.
    expect(await screen.findByText('该做这一周的回顾了')).toBeInTheDocument();
    expect(screen.queryByText('这件事做完了')).not.toBeInTheDocument();
  });

  it('says it once, for this session', async () => {
    scheduleNow();
    renderNotice();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '知道了' }));

    await waitFor(() => {
      expect(screen.queryByText('该做这一周的回顾了')).not.toBeInTheDocument();
    });
  });

  it('writes that it said so, beside the workspace', async () => {
    /*
     * `ADR-0165`: being reminded is not a fact about the notes, so the record
     * goes beside them rather than into them — and it is written **when the
     * nudge is shown**, not when it is dismissed: whether a notice that was on
     * screen was read is not something this application can know.
     */
    const storage = scheduleNow();
    renderNotice();

    expect(await screen.findByText('该做这一周的回顾了')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await storage.readText(REMINDERS_FILE)).toContain(toLocalDay(new Date()));
    });
  });

  it('says nothing the next time the window opens, on the same evening', async () => {
    /*
     * The defect this closes: the memory used to be a `Set` in a `useRef`, so
     * closing the window and opening it again the same evening asked the same
     * question again — and a workspace that reopened a few times looked exactly
     * like a reminder nobody had answered.
     */
    const storage = scheduleNow();
    const first = renderNotice();
    expect(await screen.findByText('该做这一周的回顾了')).toBeInTheDocument();
    await waitFor(async () => {
      expect(await storage.readText(REMINDERS_FILE)).toContain(toLocalDay(new Date()));
    });
    first.unmount();

    // A second window over the same workspace: the file is what remembers.
    workspaceRef.current = { ...(workspaceRef.current as Workspace), storage };
    renderNotice();

    await waitFor(() => {
      expect(screen.queryByText('该做这一周的回顾了')).not.toBeInTheDocument();
    });
  });

  it('mentions an evening nobody was there for, once', async () => {
    /*
     * The other half: a due evening that passed while the application was closed
     * used to go unmentioned forever. The fixture is a *record* from a week ago,
     * and the schedule is today's weekday — so the most recent moment is the one
     * behind us.
     */
    const now = new Date();
    // The schedule names yesterday, so the most recent moment is the one behind
    // us; the record is from a week before that, so it has nothing to do with it.
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const lastWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 8);
    const storage = createMemoryStorage({
      [REMINDERS_FILE]: `${JSON.stringify({
        version: 1,
        asked: { review: toLocalDay(lastWeek) },
      })}\n`,
    });
    workspaceRef.current = {
      storage,
      status: 'memory',
      isSovereign: false,
      canConnectDirectory: false,
      settings: {
        journalGranularity: 'weekly',
        reviewReminder: { weekday: yesterday.getDay(), hour: 0 },
      },
      connectDirectory: async () => false,
      updateSettings: async () => undefined,
    };
    renderNotice();

    expect(await screen.findByText(/的回顾还没做/u)).toBeInTheDocument();
    expect(screen.getByText(/现在做也来得及/u)).toBeInTheDocument();
  });
});
