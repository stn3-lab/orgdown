import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import {
  activityFileOf,
  activitySampleLine,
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
 * Tasks live in journal files, so this page is pointed at a workspace that
 * already contains some. Driving it through the composer would only ever
 * produce tasks for today, which is the one case that hides ordering bugs.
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
 * Builds a bucket file holding one entry.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param time - Local `HH:mm`.
 * @param content - Entry content.
 * @returns The file contents.
 */
const bucketTextFor = (day: string, time: string, content: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const bucket = resolveJournalBucket(new Date(year, month - 1, date), 'weekly');
  const draft = createJournalEntry(content, {
    id: `${day}-${time}`,
    now: new Date(year, month - 1, date, hour, minute).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture entry must not be empty.');
  }
  return appendJournalEntry('', draft, bucket);
};

/**
 * The path a day's entry lands in when the journal buckets weeks.
 *
 * A weekly bucket is named after the first day it covers, so `dayOffset(0)` is
 * only the file name on that one weekday. Writing the path by hand made these
 * fixtures pass on Monday and vanish on Tuesday.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns The bucket file's path.
 */
const weeklyBucketPath = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(new Date(year, month - 1, date), 'weekly');
  return `journal/${year}/${bucket.id}.org`;
};

/**
 * Points the page at a workspace seeded with the given files.
 * @param files - Workspace files by path.
 * @param settings - Settings the workspace already carries.
 */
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

/**
 * Writes a day relative to the machine's today.
 *
 * The task view asks the clock what is late and what is due, so a fixture with
 * hard-coded dates would mean something different tomorrow.
 *
 * @param offset - Days from today; negative is the past.
 * @returns The day, `YYYY-MM-DD`.
 */
const dayOffset = (offset: number): string => {
  const date = new Date(`${toLocalDay(new Date())}T00:00:00`);
  date.setDate(date.getDate() + offset);
  return toLocalDay(date);
};

/** Where the router currently is, for tests about addresses. */
const locationRef = { search: '' };

const LocationProbe = () => {
  locationRef.search = useLocation().search;
  return null;
};

const renderPage = (path = '/tasks') =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={[path]}>
        <LocationProbe />
        <TasksPage />
      </MemoryRouter>
    </CommandProvider>,
  );

/**
 * Switches to one of the smart lists.
 *
 * My Day is the list the page opens on, following Microsoft To Do, so a test
 * about "all the tasks" has to say so.
 *
 * @param user - User-event instance.
 * @param label - List name, as shown in the rail.
 */
const openList = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${label}`) }));
};

describe('TasksPage', () => {
  it('lists open tasks from every journal file, newest day first', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-12.org': bucketTextFor('2026-01-12', '10:00', '- [ ] ship the release'),
      'journal/2026/2026-01-05.org': bucketTextFor(
        '2026-01-05',
        '09:15',
        'shopping\n- [ ] oat milk\n- [X] coffee',
      ),
    });
    renderPage();
    await openList(user, '全部');

    expect(await screen.findByText('ship the release')).toBeInTheDocument();
    expect(screen.getByText('oat milk')).toBeInTheDocument();
    expect(screen.getByText('2 项未完成 · 共 3 项')).toBeInTheDocument();

    /*
     * The dates are the point of the grouping: a task list without them cannot
     * say when something was captured, and an earlier version silently rendered
     * empty headings because the day never reached the view.
     */
    expect(screen.getByRole('heading', { name: '2026年1月12日 周一' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '2026年1月5日 周一' })).toBeInTheDocument();

    // Finished work stays out of the way until asked for.
    expect(screen.queryByText('coffee')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /已完成 · 1 条/, expanded: false })).toBeInTheDocument();
  });

  it('checks a task off and moves it to the finished list', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', '09:15', '- [ ] oat milk'),
    });
    renderPage();
    await openList(user, '全部');

    const checkbox = await screen.findByRole('checkbox', { name: '完成：oat milk' });
    await user.click(checkbox);

    await waitFor(() => {
      expect(screen.getByText('0 项未完成 · 共 1 项')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { expanded: false })).toHaveTextContent('已完成 · 1 条');
  });

  it('shows the label of an internal link instead of Org syntax', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor(
        '2026-01-05',
        '09:15',
        '- [ ] 把结论写回 [[orgdown://note/spaced][间隔重复]]',
      ),
    });
    renderPage();
    await openList(user, '全部');

    expect(await screen.findByText('把结论写回 间隔重复')).toBeInTheDocument();
    expect(screen.queryByText(/\[\[orgdown:/)).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: '完成：把结论写回 间隔重复' }),
    ).toBeInTheDocument();
  });

  it('reopens a finished task', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', '09:15', '- [X] already done'),
    });
    renderPage();
    await openList(user, '全部');

    await user.click(await screen.findByRole('button', { expanded: false }));
    await user.click(await screen.findByRole('checkbox', { name: '重新打开：already done' }));

    await waitFor(() => {
      expect(screen.getByText('1 项未完成 · 共 1 项')).toBeInTheDocument();
    });
  });

  it('says how to create one when there is nothing to do', async () => {
    useWorkspaceWith({});
    renderPage();
    await openList(userEvent.setup(), '全部');

    expect(await screen.findByText(/没有未完成的待办/)).toBeInTheDocument();
  });

  it('tells the truth about 「我的一天」 when the workspace has no tasks at all', async () => {
    /*
     * `ADR-0181`: the sentence used to be 「从下面的建议里挑几条」 — and it could
     * only ever be shown when there was nothing below it, because a suggestion is
     * a section of this very list. With no work anywhere, that pointed at a list
     * that does not exist.
     */
    useWorkspaceWith({});
    renderPage();

    expect(await screen.findByText('今天还没有安排。')).toBeInTheDocument();
    expect(screen.queryByText(/从下面的建议里挑几条/u)).toBeNull();
  });

  it('points at the lists that do have something when nothing is due', async () => {
    useWorkspaceWith({
      [weeklyBucketPath(dayOffset(-30))]: bucketTextFor(dayOffset(-30), '10:00', '- [ ] 以后再说'),
    });
    renderPage();

    expect(await screen.findByText('今天没有到期的事。')).toBeInTheDocument();
  });

  it('gathers tasks from notes, filed under the note they live in', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/reading.org': '#+TITLE: Reading notes\n\n- [ ] finish the book\n',
    });
    renderPage();
    await openList(user, '全部');

    // A checkbox is a task wherever it was written.
    expect(await screen.findByText('finish the book')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reading notes' })).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: '完成：finish the book' }));

    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('notes/reading.org'),
      ).resolves.toContain('- [X] finish the book');
    });
  });

  it('counts a deadline down while it is inside the warning window', async () => {
    /*
     * Org's `org-deadline-warning-days` (`F-TPM-001`): a promise inside the
     * window says how close it is, so the list answers "what is coming" before
     * the day itself — and the window is the workspace's to choose.
     */
    const user = userEvent.setup();
    useWorkspaceWith({
      [weeklyBucketPath(dayOffset(0))]: bucketTextFor(
        dayOffset(0),
        '09:00',
        '* TODO 交报告\n  DEADLINE: <%s>'.replace('<%s>', `<${dayOffset(11)}>`),
      ),
    });
    renderPage();
    await openList(user, '全部');

    // Eleven days out is past 未来七天, so only the window can make it read close.
    expect(await screen.findByText(/还有 11 天/)).toBeInTheDocument();
  });

  it('keeps the countdown to what the workspace asked for', async () => {
    const user = userEvent.setup();
    useWorkspaceWith(
      {
        [weeklyBucketPath(dayOffset(0))]: bucketTextFor(
          dayOffset(0),
          '09:00',
          '* TODO 交报告\n  DEADLINE: <%s>'.replace('<%s>', `<${dayOffset(11)}>`),
        ),
      },
      { journalGranularity: 'weekly', deadlineWarningDays: 3 },
    );
    renderPage();
    await openList(user, '全部');

    expect(await screen.findByText(/交报告/)).toBeInTheDocument();
    expect(screen.queryByText(/还有 11 天/)).not.toBeInTheDocument();
  });

  it('shows a headline task with its priority and deadline', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/report.org': [
        '#+TITLE: Report',
        '',
        '* TODO [#A] Write the report',
        '  DEADLINE: <2026-12-31 Thu +1w>',
        '',
      ].join('\n'),
    });
    renderPage();
    await openList(user, '全部');

    expect(await screen.findByText('Write the report')).toBeInTheDocument();
    expect(screen.getByText('#A')).toBeInTheDocument();
    expect(screen.getByText(/截止 12月31日/)).toBeInTheDocument();
    expect(screen.getByText(/重复 \+1w/)).toBeInTheDocument();
  });

  it('switches a headline task to DONE, and only the keyword moves', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/report.org': [
        '#+TITLE: Report',
        '',
        '* TODO [#A] Write the report  :work:',
        '',
      ].join('\n'),
    });
    renderPage();
    await openList(user, '全部');

    await user.click(await screen.findByRole('checkbox', { name: '完成：Write the report' }));

    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('notes/report.org'),
      ).resolves.toContain('* DONE [#A] Write the report  :work:');
    });
  });

  it('writes when the task was finished, and takes it back when it is not', async () => {
    /*
     * The other half of `F-TPM-001` AC4, end to end: the file OrgDown writes says
     * when something finished (`ADR-0041`), and re-opening removes that claim
     * rather than leaving a completion on an open task.
     */
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/report.org': ['#+TITLE: Report', '', '* TODO Write the report', ''].join('\n'),
    });
    renderPage();
    await openList(user, '全部');

    await user.click(await screen.findByRole('checkbox', { name: '完成：Write the report' }));

    await waitFor(async () => {
      const text = (await workspaceRef.current?.storage.readText('notes/report.org')) ?? '';
      expect(text).toMatch(/\* DONE Write the report\n {2}CLOSED: \[\d{4}-\d{2}-\d{2} \w{3} \d{2}:\d{2}\]/);
    });

    await openList(user, '已完成');
    await user.click(await screen.findByRole('checkbox', { name: '重新打开：Write the report' }));

    await waitFor(async () => {
      const text = (await workspaceRef.current?.storage.readText('notes/report.org')) ?? '';
      expect(text).toContain('* TODO Write the report');
      expect(text).not.toContain('CLOSED:');
    });
  });

  it('moves a repeating task to its next occurrence, and leaves it open', async () => {
    const user = userEvent.setup();
    // Three weeks late and still weekly: the next turn is a week from today.
    const written = dayOffset(-21);
    useWorkspaceWith({
      'notes/chores.org': [
        '#+TITLE: Chores',
        '',
        '* TODO Water the plants',
        `  DEADLINE: <${written} Mon +1w>`,
        '',
      ].join('\n'),
    });
    renderPage();
    await openList(user, '全部');

    await user.click(await screen.findByRole('checkbox', { name: '顺延到下一次：Water the plants' }));

    await waitFor(async () => {
      const text = await workspaceRef.current?.storage.readText('notes/chores.org');
      // Only the day moved: the time, the weekday and the repeater are the
      // user's words, and the rhythm survives being late.
      expect(text).toContain(`DEADLINE: <${dayOffset(7)} Mon +1w>`);
      // It comes back, so it is not finished — the tick reschedules it.
      expect(text).toContain('* TODO Water the plants');
    });
  });

  it('counts a `++` repeater from today rather than from the missed days', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/chores.org': [
        '#+TITLE: Chores',
        '',
        '* TODO Standup notes',
        `  DEADLINE: <${dayOffset(-10)} Mon ++1d>`,
        '',
      ].join('\n'),
    });
    renderPage();
    await openList(user, '全部');

    await user.click(await screen.findByRole('checkbox', { name: '顺延到下一次：Standup notes' }));

    await waitFor(async () => {
      const text = await workspaceRef.current?.storage.readText('notes/chores.org');
      // "Every day from now on" is tomorrow, not ten days of arrears.
      expect(text).toContain(`DEADLINE: <${dayOffset(1)} Mon ++1d>`);
    });
  });

  it('rolls a repeating headline written in the journal too', async () => {
    const user = userEvent.setup();
    const written = dayOffset(-21);
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor(
        '2026-01-05',
        '09:15',
        ['* TODO 交房租', `  DEADLINE: <${written} Mon +1w>`].join('\n'),
      ),
    });
    renderPage();
    await openList(user, '全部');

    await user.click(await screen.findByRole('checkbox', { name: '顺延到下一次：交房租' }));

    // The journal writes through its own repository, and the date rolls there
    // exactly as it does in a note.
    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('journal/2026/2026-01-05.org'),
      ).resolves.toContain(`DEADLINE: <${dayOffset(7)} Mon +1w>`);
    });
  });

  it('says a repeating task will be rescheduled rather than finished', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/chores.org': [
        '#+TITLE: Chores',
        '',
        '* TODO Water the plants',
        `  DEADLINE: <${dayOffset(1)} Mon +1w>`,
        '- [ ] kitchen',
        '',
      ].join('\n'),
    });
    renderPage();
    await openList(user, '全部');

    /*
     * A control that promises "完成" and then leaves the task open is lying to
     * whoever is listening rather than looking, so the label follows what the
     * file will actually say afterwards.
     */
    expect(
      await screen.findByRole('checkbox', { name: '顺延到下一次：Water the plants' }),
    ).toBeInTheDocument();
    // The checkbox only borrowed the date: ticking it is still "完成".
    expect(screen.getByRole('checkbox', { name: '完成：kitchen' })).toBeInTheDocument();
  });

  it('does not move a heading\u2019s date because a checkbox under it was ticked', async () => {
    const user = userEvent.setup();
    const written = dayOffset(-21);
    useWorkspaceWith({
      'notes/chores.org': [
        '#+TITLE: Chores',
        '',
        '* TODO Water the plants',
        `  DEADLINE: <${written} Mon +1w>`,
        '- [ ] kitchen',
        '',
      ].join('\n'),
    });
    renderPage();
    await openList(user, '全部');

    await user.click(await screen.findByRole('checkbox', { name: '完成：kitchen' }));

    await waitFor(async () => {
      const text = await workspaceRef.current?.storage.readText('notes/chores.org');
      expect(text).toContain('- [X] kitchen');
      /*
       * The heading is a task of its own and keeps its date: a checkbox
       * inherits the dates of the block it sits in, so rescheduling it here
       * would move a promise the user made about the whole block.
       */
      expect(text).toContain(`DEADLINE: <${written} Mon +1w>`);
    });
  });

  it('groups a plan by when things are due', async () => {
    const user = userEvent.setup();
    // Relative to the machine's today, because that is what the view asks.
    useWorkspaceWith({
      'notes/plan.org': [
        '#+TITLE: Plan',
        '',
        `* TODO Late thing`,
        `  DEADLINE: <${dayOffset(-3)} Mon>`,
        `* TODO Due today`,
        `  DEADLINE: <${dayOffset(0)} Tue>`,
        '* TODO No date at all',
        '',
      ].join('\n'),
    });
    renderPage();
    await openList(user, '计划');

    // The sections read the way a calendar does: late, today, then someday.
    expect(await screen.findByRole('heading', { name: '逾期' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '今天' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '没有日期' })).toBeInTheDocument();
    expect(screen.getByText('Late thing')).toBeInTheDocument();
    expect(screen.getByText('Due today')).toBeInTheDocument();
    expect(screen.getByText('No date at all')).toBeInTheDocument();
    expect(screen.getByText(/逾期 3 天/)).toBeInTheDocument();
  });

  it('suggests what the day is asking for, and lets the user decide', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/plan.org': [
        '#+TITLE: Plan',
        '',
        '* TODO Late thing',
        `  DEADLINE: <${dayOffset(-2)} Mon>`,
        '* TODO Some day',
        '',
      ].join('\n'),
    });
    renderPage();

    // My Day opens with suggestions rather than with everything.
    expect(await screen.findByRole('heading', { name: '建议' })).toBeInTheDocument();
    expect(screen.getByText('Late thing')).toBeInTheDocument();
    expect(screen.queryByText('Some day')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '今天的清单' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '加入我的一天：Late thing' }));

    // The decision is visible at once, and recorded beside the workspace.
    expect(await screen.findByRole('heading', { name: '今天的清单' })).toBeInTheDocument();
    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('.orgdown/my-day.json'),
      ).resolves.toContain('note:plan:');
    });

    await user.click(screen.getByRole('button', { name: '从我的一天移除：Late thing' }));

    // Taking it back leaves the task where it was, off today's list.
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '今天的清单' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: '建议' })).toBeInTheDocument();
  });

  it('reads as one page per list, not as a filtered table', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/plan.org': [
        '#+TITLE: Plan',
        '',
        '* TODO Late thing',
        `  DEADLINE: <${dayOffset(-1)} Sun>`,
        '* TODO [#A] Later thing',
        `  DEADLINE: <${dayOffset(20)} Sat>`,
        '',
      ].join('\n'),
    });
    renderPage();

    // The list the user is on names the page, and its count is on the switcher.
    expect(await screen.findByRole('heading', { level: 1, name: '我的一天' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^计划/ })).toHaveTextContent('2');

    await openList(user, '计划');
    expect(screen.getByRole('heading', { level: 1, name: '计划' })).toBeInTheDocument();

    await openList(user, '重要');
    expect(screen.getByRole('heading', { level: 1, name: '重要' })).toBeInTheDocument();
    expect(screen.getByText('Later thing')).toBeInTheDocument();
    expect(screen.queryByText('Late thing')).not.toBeInTheDocument();
  });

  it('keeps an undated task out of today unless it is chosen', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/plan.org': ['#+TITLE: Plan', '', '* TODO Some day', ''].join('\n'),
    });
    renderPage();

    // Nothing is late or due, so My Day has nothing to suggest.
    expect(
      await screen.findByText(/今天还没有安排/),
    ).toBeInTheDocument();

    await openList(user, '全部');
    await user.click(await screen.findByRole('button', { name: '加入我的一天：Some day' }));

    // Adding from another list does not move the user; going back shows it.
    await openList(user, '我的一天');

    expect(await screen.findByRole('heading', { name: '今天的清单' })).toBeInTheDocument();
  });

  it('gives each list an address, so a refresh stays where it was', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({ 'notes/plan.org': ['#+TITLE: Plan', '', '* TODO [#A] Thing', ''].join('\n') });
    renderPage();

    await openList(user, '重要');

    // A list is a place, and a place can be linked to or reloaded into.
    await waitFor(() => {
      expect(locationRef.search).toContain('list=important');
    });
    expect(screen.getByRole('heading', { level: 1, name: '重要' })).toBeInTheDocument();
  });

  it('keeps a plan that has come round out of the late section', async () => {
    /*
     * `SCHEDULED:` says when, `DEADLINE:` says by when. A plan whose day has
     * passed is a task on the plate, not a failure — only a deadline can be
     * missed (`ADR-0028`'s two lines of time, read as two promises).
     */
    const yesterday = dayOffset(-1);
    useWorkspaceWith({
      'journal/2026/2026-09-07.org': bucketTextFor(
        dayOffset(-3),
        '09:00',
        `* TODO start the draft\n  SCHEDULED: <${yesterday} Sun>`,
      ),
    });
    renderPage('/tasks?list=planned');

    expect(await screen.findByRole('heading', { name: '今天' })).toBeInTheDocument();
    expect(screen.getByText('计划 昨天')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '逾期' })).not.toBeInTheDocument();
  });

  it('holds a state the document parked below the plan, and out of the day', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/plan.org': [
        '#+TITLE: Plan',
        '#+TODO: TODO DOING WAITING | DONE',
        '',
        '* WAITING reply from Sam',
        '  DEADLINE: <2026-09-01 Tue>',
        '',
      ].join('\n'),
    });
    renderPage('/tasks?list=planned');

    /*
     * The document declared WAITING after "in progress", which is its way of
     * saying "this is not a next action": no date bucket, no place among the
     * day's suggestions, but still somewhere to be found — with the document's
     * own word on the row.
     */
    expect(await screen.findByRole('heading', { name: '等待 / 搁置' })).toBeInTheDocument();
    expect(screen.getByText('WAITING')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '逾期' })).not.toBeInTheDocument();

    await openList(user, '我的一天');
    expect(screen.queryByText('reply from Sam')).not.toBeInTheDocument();
  });

  it('answers "what am I waiting on" as a list of its own', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'notes/plan.org': [
        '#+TITLE: Plan',
        '#+TODO: TODO DOING WAITING | DONE',
        '',
        '* TODO write the report',
        '  DEADLINE: <2026-09-30 Wed>',
        '',
        '* WAITING reply from Sam',
        '  DEADLINE: <2026-09-01 Tue>',
        '',
        '* WAITING a sketch from the designer',
        '',
      ].join('\n'),
    });
    renderPage('/tasks?list=waiting');

    /*
     * `ADR-0146`: the plan ends with the parked corner and this list is that
     * corner by itself, so "what is not moving" does not have to be read out of
     * the bottom of a week of dated work. The dated task is not in it: waiting is
     * about the state, not about the date.
     */
    expect(await screen.findByRole('heading', { level: 1, name: '等待 / 搁置' })).toBeInTheDocument();
    // One heading, not two: the list *is* the waiting corner, so a section
    // titled after the page would say the same words sixty pixels apart.
    expect(
      screen.queryByRole('heading', { level: 2, name: '等待 / 搁置' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('reply from Sam')).toBeInTheDocument();
    expect(screen.getByText('a sketch from the designer')).toBeInTheDocument();
    expect(screen.queryByText('write the report')).not.toBeInTheDocument();

    /*
     * And there is nowhere to type: a new task is written as a checkbox line,
     * and a checkbox can never carry a parked keyword (`ADR-0024`). A composer
     * here would produce a task that does not appear in the list it was typed in.
     */
    expect(screen.queryByLabelText('添加待办')).not.toBeInTheDocument();

    // The same list in the rail, with the count the page shows.
    await openList(user, '等待 / 搁置');
    expect(locationRef.search).toBe('?list=waiting');
  });

  it('opens on the list the address names, so a rail row is a real link', async () => {
    useWorkspaceWith({ 'notes/plan.org': ['#+TITLE: Plan', '', '* TODO [#A] Thing', ''].join('\n') });

    /*
     * The rail links straight here, so the page cannot keep a list of its own
     * in state: the address is the only place the choice lives.
     */
    renderPage('/tasks?list=important');

    expect(await screen.findByRole('heading', { level: 1, name: '重要' })).toBeInTheDocument();
    expect(screen.getByText('Thing')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^重要/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('adds a task by typing it, and keeps the caret for the next one', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({});
    renderPage();

    const input = await screen.findByLabelText('添加待办');
    await user.type(input, '买燕麦奶{Enter}');

    // A task is content: it lands in today's journal as a checkbox line.
    await waitFor(async () => {
      const buckets = (await workspaceRef.current?.storage.list('journal')) ?? [];
      expect(buckets).toHaveLength(1);
      await expect(
        workspaceRef.current?.storage.readText(buckets[0] as string),
      ).resolves.toContain('- [ ] 买燕麦奶');
    });
    expect(screen.getByText('买燕麦奶')).toBeInTheDocument();
    expect(input).toHaveValue('');
    // The field stays put, because people add several in a row.
    expect(document.activeElement).toBe(input);
  });

  it('puts a task typed into My Day on today\'s list', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({});
    renderPage();

    await user.type(await screen.findByLabelText('添加待办'), '今天要做的事{Enter}');

    expect(await screen.findByRole('heading', { name: '今天的清单' })).toBeInTheDocument();
    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('.orgdown/my-day.json'),
      ).resolves.toContain('journal:');
    });
  });

  it('ignores an empty line', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({});
    renderPage();

    await user.type(await screen.findByLabelText('添加待办'), '   {Enter}');

    await expect(workspaceRef.current?.storage.list('journal')).resolves.toEqual([]);
  });

  it('shows a task with its steps, and how much of it is done', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor(
        '2026-01-05',
        '09:15',
        ['- [ ] 写周报', '  - [x] 收集数字', '  - [ ] 起草'].join('\n'),
      ),
    });
    renderPage();
    await openList(user, '全部');

    // A step is part of a task, not a second task: one row, with its progress.
    expect(await screen.findByText('写周报')).toBeInTheDocument();
    expect(screen.queryByText('收集数字')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '展开步骤：写周报' })).toHaveTextContent('1/2');

    await user.click(screen.getByRole('button', { name: '展开步骤：写周报' }));

    expect(screen.getByText('收集数字')).toBeInTheDocument();
    expect(screen.getByText('起草')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '完成步骤：收集数字' })).toBeChecked();

    await user.click(screen.getByRole('checkbox', { name: '完成步骤：起草' }));

    // Toggling a step writes back through the same repository as its task, and
    // only that one character moves.
    await waitFor(async () => {
      await expect(
        workspaceRef.current?.storage.readText('journal/2026/2026-01-05.org'),
      ).resolves.toContain('- [X] 起草');
    });
  });

  it('keeps a task that is only a step out of the list', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-05.org': bucketTextFor(
        '2026-01-05',
        '09:15',
        ['- [ ] 写周报', '  - [ ] 收集数字'].join('\n'),
      ),
    });
    renderPage();
    await openList(user, '全部');

    // The list says one thing to do, and the header counts one thing.
    expect(await screen.findByText('写周报')).toBeInTheDocument();
    expect(screen.getByText('1 项未完成 · 共 1 项')).toBeInTheDocument();
  });

  describe('the board', () => {
    it('opens as a list, and remembers the layout the user picks', async () => {
      const user = userEvent.setup();
      useWorkspaceWith({});
      renderPage();

      expect(screen.queryByRole('region', { name: /进行中/ })).not.toBeInTheDocument();

      await user.click(await screen.findByRole('button', { name: '看板布局' }));

      // The choice belongs to the workspace, like the note list's layout.
      expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({
        tasksLayout: 'board',
      });
    });

    it('shows the open list as three columns', async () => {
      useWorkspaceWith(
        {
          'journal/2026/2026-01-05.org': bucketTextFor(
            '2026-01-05',
            '09:15',
            ['- [ ] oat milk', '- [-] in progress', '- [X] coffee'].join('\n'),
          ),
        },
        { journalGranularity: 'weekly', tasksLayout: 'board' },
      );
      renderPage();
      await openList(userEvent.setup(), '全部');

      const open = await screen.findByRole('region', { name: '待办，1 项' });
      expect(within(open).getByText('oat milk')).toBeInTheDocument();
      expect(within(screen.getByRole('region', { name: '进行中，1 项' })).getByText('in progress')).toBeInTheDocument();
      expect(within(screen.getByRole('region', { name: '已完成，1 项' })).getByText('coffee')).toBeInTheDocument();
    });

    it('writes the state a card is dropped on, as one character', async () => {
      useWorkspaceWith(
        {
          'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', '09:15', '- [ ] oat milk'),
        },
        { journalGranularity: 'weekly', tasksLayout: 'board' },
      );
      renderPage();
      await openList(userEvent.setup(), '全部');

      const card = (await screen.findByText('oat milk')).closest('li');
      const data = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
      fireEvent.dragStart(card as HTMLElement, { dataTransfer: data });
      fireEvent.drop(await screen.findByRole('region', { name: /^进行中/ }), { dataTransfer: data });

      await waitFor(async () => {
        await expect(
          workspaceRef.current?.storage.readText('journal/2026/2026-01-05.org'),
        ).resolves.toContain('- [-] oat milk');
      });
      expect(await screen.findByRole('status')).toHaveTextContent('已移到「进行中」');
    });

    it('moves a headline into a state its document declared', async () => {
      useWorkspaceWith(
        {
          'journal/2026/2026-01-05.org': bucketTextFor(
            '2026-01-05',
            '09:15',
            ['#+TODO: TODO DOING | DONE', '* TODO 写周报'].join('\n'),
          ),
        },
        { journalGranularity: 'weekly', tasksLayout: 'board' },
      );
      renderPage();
      await openList(userEvent.setup(), '全部');

      const card = (await screen.findByText('写周报')).closest('li');
      const data = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
      fireEvent.dragStart(card as HTMLElement, { dataTransfer: data });
      fireEvent.drop(await screen.findByRole('region', { name: /^进行中/ }), { dataTransfer: data });

      await waitFor(async () => {
        await expect(
          workspaceRef.current?.storage.readText('journal/2026/2026-01-05.org'),
        ).resolves.toContain('* DOING 写周报');
      });
    });

    it('says so instead of inventing a keyword the document never declared', async () => {
      useWorkspaceWith(
        {
          'journal/2026/2026-01-05.org': bucketTextFor('2026-01-05', '09:15', '* TODO 写周报'),
        },
        { journalGranularity: 'weekly', tasksLayout: 'board' },
      );
      renderPage();
      await openList(userEvent.setup(), '全部');

      const before = await workspaceRef.current?.storage.readText('journal/2026/2026-01-05.org');
      const card = (await screen.findByText('写周报')).closest('li');
      const data = { setData: vi.fn(), effectAllowed: '', dropEffect: '' };
      fireEvent.dragStart(card as HTMLElement, { dataTransfer: data });
      fireEvent.drop(await screen.findByRole('region', { name: /^进行中/ }), { dataTransfer: data });

      /*
       * `DOING` in a file that never declared it is a word Emacs does not read
       * as a keyword, so the honest answer is to leave the file alone and say
       * why rather than to write something that would silently stop being a
       * task.
       */
      expect(await screen.findByRole('status')).toHaveTextContent('没有改动');
      await expect(
        workspaceRef.current?.storage.readText('journal/2026/2026-01-05.org'),
      ).resolves.toBe(before);
    });
  });

  it('reads the day, offers every list at any width, and reports the work in hand', async () => {
    const user = userEvent.setup();
    useWorkspaceWith({
      'journal/2026/2026-01-12.org': bucketTextFor('2026-01-12', '10:00', '- [ ] ship the release'),
    });
    renderPage();
    await openList(user, '全部');

    /*
     * The rail owns the contextual map above `lg`; the page carries the same
     * choices only where the rail is absent. Keeping both in the tree would be
     * a second, conflicting navigation on a desktop window.
     */
    const tabs = screen.getByRole('navigation', { name: '切换清单' });
    expect(tabs).toHaveClass('lg:hidden');
    for (const label of ['我的一天', '计划', '等待 / 搁置', '重要', '全部']) {
      expect(within(tabs).getByRole('button', { name: new RegExp(`^${label}`) })).toBeInTheDocument();
    }

    // The day stands beside the list's name: 「我的一天」 needs a day.
    expect(screen.getByText(/^\d{1,2}月\d{1,2}日 ·$/)).toBeInTheDocument();

    // Nothing is running, so the page does not claim to know what is in hand.
    expect(screen.queryByRole('region', { name: '现在做' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '开始计时：ship the release' }));

    const focus = await screen.findByRole('region', { name: '现在做' });
    expect(within(focus).getByRole('heading', { name: 'ship the release' })).toBeInTheDocument();

    // Starting from the block, and stopping from it, is the same clock.
    await user.click(within(focus).getByRole('button', { name: '停止' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '现在做' })).not.toBeInTheDocument(),
    );
  });

  it('lets a recorded clock be corrected, as a write to the file', async () => {
    /*
     * A clock with the wrong end time makes every total below it wrong, and
     * until now the only way to fix one was to open the file in Emacs
     * (`F-TPM-007` AC2.1) — the writers have been in `orgdown-core` since
     * `ADR-0028` with nothing reaching them.
     */
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    useWorkspaceWith({
      [path]: bucketTextFor(
        day,
        '09:00',
        ['- [ ] 写周报', '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45]'].join('\n'),
      ),
    });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));

    // What the file says, in the two ends of the platform's own control.
    const end = await screen.findByLabelText('结束时间');
    expect(end).toHaveValue('2026-09-14T10:45');

    fireEvent.change(end, { target: { value: '2026-09-14T11:45' } });
    await user.click(screen.getByRole('button', { name: '保存第 1 条' }));

    await waitFor(async () => {
      const text = await workspaceRef.current?.storage.readText(path);
      expect(text).toContain('CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 11:45] => 2:15');
    });
  });

  it('re-files a recorded interval under another task, in one gesture', async () => {
    /*
     * `ADR-0182`: the mistake a clock makes is being started on the wrong thing.
     * Until now the fix was "delete it here, add it there", which is two files
     * and two undo steps for one hour.
     */
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    useWorkspaceWith({
      [path]: bucketTextFor(
        day,
        '09:00',
        [
          '- [ ] 写周报',
          '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45]',
          '',
          '- [ ] 读资料',
        ].join('\n'),
      ),
    });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));
    // Scoped to the dialog: the list behind it has rows for the same tasks.
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: '挪到别的任务：第 1 条' }));
    await user.click(dialog.getByRole('button', { name: /^读资料/u }));

    await waitFor(async () => {
      const text = (await workspaceRef.current?.storage.readText(path)) ?? '';
      // One hour, still recorded once, and now filed under the second task.
      expect(text.match(/CLOCK:/gu)).toHaveLength(1);
      expect(text.indexOf('CLOCK:')).toBeGreaterThan(text.indexOf('读资料'));
    });
  });

  it('splits one sitting into two, where the work broke', async () => {
    /*
     * `ADR-0183`: a timer started before a conversation and stopped after it
     * covers two pieces of work, and one line attributes the whole hour to
     * whichever task is on top.
     */
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    useWorkspaceWith({
      [path]: bucketTextFor(
        day,
        '09:00',
        ['- [ ] 写周报', '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 10:00]'].join('\n'),
      ),
    });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: '拆成两条：第 1 条' }));

    // It opens on the middle of the sitting, and the user types over it.
    const middle = dialog.getByLabelText('拆开的中间时刻');
    expect(middle).toHaveValue('2026-09-14T09:30');
    fireEvent.change(middle, { target: { value: '2026-09-14T09:25' } });
    await user.click(dialog.getByRole('button', { name: '保存拆开后的两条：第 1 条' }));

    await waitFor(async () => {
      const text = (await workspaceRef.current?.storage.readText(path)) ?? '';
      // Two lines, in the place the one line was, each with its own duration.
      expect(text).toContain('CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 09:25] => 0:25');
      expect(text).toContain('CLOCK: [2026-09-14 Mon 09:25]--[2026-09-14 Mon 10:00] => 0:35');
      expect(text).not.toContain('09:00]--[2026-09-14 Mon 10:00]');
    });
  });

  it('refuses a moment that is not inside the sitting', async () => {
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    useWorkspaceWith({
      [path]: bucketTextFor(
        day,
        '09:00',
        ['- [ ] 写周报', '  CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 10:00]'].join('\n'),
      ),
    });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: '拆成两条：第 1 条' }));
    fireEvent.change(dialog.getByLabelText('拆开的中间时刻'), { target: { value: '2026-09-14T10:00' } });
    await user.click(dialog.getByRole('button', { name: '保存拆开后的两条：第 1 条' }));

    expect(await dialog.findByText(/这一刻要在开始与结束之间/u)).toBeInTheDocument();
    const text = (await workspaceRef.current?.storage.readText(path)) ?? '';
    expect(text).toContain('CLOCK: [2026-09-14 Mon 09:00]--[2026-09-14 Mon 10:00]');
  });

  it('refuses a correction whose end is before its start', async () => {
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    const before = bucketTextFor(
      day,
      '09:00',
      ['- [ ] 写周报', '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45]'].join('\n'),
    );
    useWorkspaceWith({ [path]: before });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));

    const end = await screen.findByLabelText('结束时间');
    fireEvent.change(end, { target: { value: '2026-09-14T09:00' } });
    await user.click(screen.getByRole('button', { name: '保存第 1 条' }));

    // A negative interval is a line no reader can add up, so it is not written.
    expect(await screen.findByRole('status')).toHaveTextContent('结束时间不能早于开始时间');
    await expect(workspaceRef.current?.storage.readText(path)).resolves.toBe(before);
  });

  it('records an interval the user remembered afterwards', async () => {
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    useWorkspaceWith({
      [path]: bucketTextFor(
        day,
        '09:00',
        ['- [ ] 写周报', '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45]'].join('\n'),
      ),
    });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));
    await user.click(await screen.findByRole('button', { name: '补一条' }));

    /*
     * `ADR-0147`: forgetting to start a clock used to mean opening the file in
     * Emacs. The form opens on a guess — the end of the last interval, eleven
     * hours later than the fixture's fixed times, so the test types both ends.
     */
    const start = screen.getByLabelText('补记的开始时间');
    const end = screen.getByLabelText('补记的结束时间');
    expect(start).toHaveValue('2026-09-14T10:45');

    fireEvent.change(start, { target: { value: '2026-09-14T11:15' } });
    fireEvent.change(end, { target: { value: '2026-09-14T12:30' } });
    await user.click(screen.getByRole('button', { name: '保存补记的那一条' }));

    await waitFor(async () => {
      const text = await workspaceRef.current?.storage.readText(path);
      expect(text).toContain('CLOCK: [2026-09-14 Mon 11:15]--[2026-09-14 Mon 12:30] => 1:15');
      // The interval that was already there is untouched, and both are in the
      // list once the dialog re-reads the file.
      expect(text).toContain('CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45]');
    });
    expect(await screen.findByDisplayValue('2026-09-14T12:30')).toBeInTheDocument();
  });

  it('refuses a remembered interval whose end is before its start', async () => {
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    const before = bucketTextFor(day, '09:00', '- [ ] 写周报');
    useWorkspaceWith({ [path]: before });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));
    await user.click(await screen.findByRole('button', { name: '补一条' }));

    fireEvent.change(screen.getByLabelText('补记的开始时间'), {
      target: { value: '2026-09-14T12:00' },
    });
    fireEvent.change(screen.getByLabelText('补记的结束时间'), {
      target: { value: '2026-09-14T11:00' },
    });
    await user.click(screen.getByRole('button', { name: '保存补记的那一条' }));

    expect(await screen.findByRole('status')).toHaveTextContent('结束不能早于开始');
    await expect(workspaceRef.current?.storage.readText(path)).resolves.toBe(before);
  });

  it('deletes a clock that was a mistake', async () => {
    const day = dayOffset(0);
    const path = weeklyBucketPath(day);
    useWorkspaceWith({
      [path]: bucketTextFor(
        day,
        '09:00',
        ['- [ ] 写周报', '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45]'].join('\n'),
      ),
    });
    const user = userEvent.setup();
    renderPage('/tasks?list=all');
    await screen.findByText('写周报');

    await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
    await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));
    await user.click(await screen.findByRole('button', { name: '删除第 1 条' }));

    await waitFor(async () => {
      const text = await workspaceRef.current?.storage.readText(path);
      expect(text).not.toContain('CLOCK:');
    });
  });

  /*
   * The machine's own record (`ADR-0152`), driven from the file the desktop
   * shell writes: the day is offered where a clock is written, and nothing
   * reaches the user's text until it is confirmed.
   */
  describe('what the machine recorded', () => {
    /**
     * The clock is frozen at noon **today**, and the record is one of today's
     * stretches.
     *
     * Not decoration: this page reads **today's** record and today's clocks
     * (`useTimeTracking`), so "10:00 today" is offered only after 10:45, and a
     * stretch running up to "now" changes length with the moment the suite runs.
     * A record can only be tested against a day that is not still happening, and
     * freezing is how that is said. It also keeps the label stable at every hour
     * and in every timezone (`ADR-0194`).
     */
    const freezeAtNoon = (): void => {
      const today = new Date();
      /*
       * `shouldAdvanceTime` matters: the page's own waits (`findBy…`, `waitFor`)
       * are timers, and a clock that never moves is a test that hangs. The point
       * is only that the day has a fixed late-morning "now".
       */
      vi.useFakeTimers({
        now: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0),
        shouldAdvanceTime: true,
      });
    };

    afterEach(() => {
      vi.useRealTimers();
    });

    /** One day of samples, five minutes apart, the way the recorder writes them. */
    const dayOfSamples = (day: string, from: string, to: string, app: string): string => {
      const start = new Date(`${day}T${from}:00`).getTime();
      const end = new Date(`${day}T${to}:00`).getTime();
      const lines: string[] = [];
      for (let moment = start; moment <= end; moment += 5 * 60 * 1000) {
        lines.push(activitySampleLine({ at: new Date(moment).toISOString(), app, idle: false }));
      }
      return lines.join('');
    };

    it('offers a stretch, and writes it only once it is confirmed', async () => {
      freezeAtNoon();
      const day = dayOffset(0);
      const path = weeklyBucketPath(day);
      useWorkspaceWith({
        [path]: bucketTextFor(day, '09:00', '- [ ] 写周报'),
        [activityFileOf(day)]: dayOfSamples(day, '10:00', '10:45', 'com.apple.dt.Xcode'),
      });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderPage('/tasks?list=all');
      await screen.findByText('写周报');

      await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
      await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));

      const row = await screen.findByText('Xcode');
      expect(row).toBeInTheDocument();
      expect(screen.getByText('10:00–10:45')).toBeInTheDocument();
      // Reading the day is not writing it: the file still holds no clock line.
      await expect(workspaceRef.current?.storage.readText(path)).resolves.not.toContain('CLOCK:');

      await user.click(screen.getByRole('button', { name: '用 10:00 那一段' }));
      expect(screen.getByLabelText('补记的开始时间')).toHaveValue(`${day}T10:00`);
      expect(screen.getByLabelText('补记的结束时间')).toHaveValue(`${day}T10:45`);
      await user.click(screen.getByRole('button', { name: '保存补记的那一条' }));

      await waitFor(async () => {
        const text = await workspaceRef.current?.storage.readText(path);
        expect(text).toContain('CLOCK: [');
        expect(text).toContain('10:00]--[');
        expect(text).toContain('10:45]');
      });
    });

    it('does not offer a stretch a clock already covers', async () => {
      freezeAtNoon();
      const day = dayOffset(0);
      const path = weeklyBucketPath(day);
      useWorkspaceWith({
        [path]: bucketTextFor(
          day,
          '09:00',
          ['- [ ] 写周报', `  CLOCK: [${day} 10:05]--[${day} 10:20]`].join('\n'),
        ),
        [activityFileOf(day)]: dayOfSamples(day, '10:00', '10:45', 'com.apple.dt.Xcode'),
      });

      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderPage('/tasks?list=all');
      await screen.findByText('写周报');
      await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
      await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));

      // The day is answered for that time, so the list says nothing about it.
      await screen.findByLabelText('结束时间');
      expect(screen.queryByText('Xcode')).toBeNull();
    });

    it('remembers "not this one"', async () => {
      freezeAtNoon();
      const day = dayOffset(0);
      const path = weeklyBucketPath(day);
      useWorkspaceWith({
        [path]: bucketTextFor(day, '09:00', '- [ ] 写周报'),
        [activityFileOf(day)]: dayOfSamples(day, '10:00', '10:45', 'com.apple.dt.Xcode'),
      });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      renderPage('/tasks?list=all');
      await screen.findByText('写周报');

      await user.click(await screen.findByRole('button', { name: '更多：写周报' }));
      await user.click(await screen.findByRole('menuitem', { name: '计时记录…' }));
      await user.click(await screen.findByRole('button', { name: '不用 10:00 那一段' }));

      await waitFor(() => expect(screen.queryByText('Xcode')).toBeNull());
      // Remembered in a file beside the record, so reopening does not ask again.
      await expect(
        workspaceRef.current?.storage.readText('.orgdown/activity/dismissed.json'),
      ).resolves.toContain('dismissed');
    });
  });
});
