import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { formatClockStamp } from '@orgdown/orgdown-core';
import { createMemoryStorage, type StoragePort } from '@/shared/lib/storage';
import type { Workspace } from '@/app/providers/workspace-context';
import { CommandProvider } from '@/features/commands';
import InsightCalendar from './InsightCalendar';

// The calendar is a view over the files, so these tests point it at a workspace
// that already holds a plan, a promise and a recorded session, and then read
// what it drew — and what it wrote, where the gestures write.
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

/** A local moment. */
const at = (year: number, month: number, day: number, hour = 9, minute = 0): Date =>
  new Date(year, month - 1, day, hour, minute);

/**
 * Points the page at a workspace seeded with the given files.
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

/** Where the router is, for the tests about addresses. */
const locationRef = { search: '' };

const LocationProbe = () => {
  locationRef.search = useLocation().search;
  return null;
};

const renderPage = (path = '/insight') =>
  render(
    <CommandProvider>
      <MemoryRouter initialEntries={[path]}>
        <LocationProbe />
        <InsightCalendar />
      </MemoryRouter>
    </CommandProvider>,
  );

/** A workspace with a plan, a promise, an appointment and a recorded session. */
const useSeededWorkspace = (): StoragePort => {
  return useWorkspaceWith({
    'notes/plan.org': [
      '#+TITLE: Plan',
      '',
      '* TODO write the report',
      '  SCHEDULED: <2026-09-18 Fri>',
      '  DEADLINE: <2026-09-21 Mon>',
      '  :LOGBOOK:',
      `  CLOCK: ${formatClockStamp(at(2026, 9, 14, 9, 30))}--${formatClockStamp(
        at(2026, 9, 14, 10, 45),
      )} => 1:15`,
      '  :END:',
      '',
      '* Monday',
      '  <2026-09-14 Mon 11:00-12:00> standup',
      '',
    ].join('\n'),
  });
};

describe('InsightCalendar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('says where the recorded time of this window went, by tag', async () => {
    /*
     * `ADR-0184`: the same range the grid is drawing, asked about effort rather
     * than about appointments. The repeated hour under two tags is visible in
     * the data itself, so the sidebar does not need to explain it (`ADR-0296`).
     */
    useWorkspaceWith({
      'notes/tech.org': [
        '#+TITLE: Tech',
        '',
        '* TODO 读资料',
        '  :LOGBOOK:',
        `  CLOCK: ${formatClockStamp(at(2026, 9, 14, 9, 0))}--${formatClockStamp(
          at(2026, 9, 14, 10, 0),
        )} => 1:00`,
        '  :END:',
        '#技术 #方法',
        '',
      ].join('\n'),
      'notes/loose.org': [
        '#+TITLE: Loose',
        '',
        '* TODO 没归类的事',
        '  :LOGBOOK:',
        `  CLOCK: ${formatClockStamp(at(2026, 9, 15, 9, 0))}--${formatClockStamp(
          at(2026, 9, 15, 9, 30),
        )} => 0:30`,
        '  :END:',
        '',
      ].join('\n'),
    });
    renderPage('/insight?scale=month&anchor=2026-09-01');

    const sidebar = await screen.findByRole('navigation', { name: '日历来源' });
    expect(await within(sidebar).findByText('#技术')).toBeInTheDocument();
    expect(within(sidebar).getByText('#方法')).toBeInTheDocument();
    // The same hour, under both tags: that is the rule, not a rounding error.
    expect(within(sidebar).getAllByText('1:00')).toHaveLength(2);
    // Time whose document carries no tag is a row of its own, not a hole.
    expect(within(sidebar).getByText('未打标签')).toBeInTheDocument();
    expect(within(sidebar).getByText('0:30')).toBeInTheDocument();
    expect(within(sidebar).queryByText(/各项相加会大于总时长/u)).not.toBeInTheDocument();
  });

  it('opens as a month, with the toolbar Apple arranges', async () => {
    useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    // The period is the calendar's own heading under the review shell's 回看,
    // the four sizes are one segmented control, and today is one button rather
    // than a trip back through the arrows.
    expect(await screen.findByRole('heading', { level: 2, name: '2026年9月' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '视图' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '月' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '今天' })).toBeInTheDocument();
  });

  it('wraps the toolbar, and keeps the period wide enough to read', async () => {
    useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    /*
     * Six controls and the period on one line do not fit at 320px: measured, the
     * period collapsed to 0px wide and the size switcher's right edge sat at
     * 399px in a 320px window — 月 and 年 could not be pressed at all
     * (`ADR-0142`). jsdom computes no layout, so the test holds the rule that the
     * probe measured: the toolbar wraps and the period has a floor.
     */
    const title = await screen.findByRole('heading', { level: 2, name: '2026年9月' });
    expect(title).toHaveClass('min-w-[6.5rem]');
    expect(title.closest('[data-calendar-toolbar]')).toHaveClass('flex-wrap');
  });

  it('puts a plan, a promise and an appointment on their own days', async () => {
    useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    // A task with two dates is drawn twice — the day it starts and the day it is
    // due — because those are two facts about the calendar.
    const cells = await screen.findAllByText('write the report', { selector: 'a' });
    expect(cells.map((cell) => cell.closest('[data-day]')?.getAttribute('data-day'))).toEqual([
      // The recorded session is drawn against the task it was recorded on, so
      // the same words turn up on the day the work actually happened.
      '2026-09-14',
      '2026-09-18',
      '2026-09-21',
    ]);

    const standup = await screen.findByText('standup', { selector: 'a' });
    expect(standup.closest('[data-day]')?.getAttribute('data-day')).toBe('2026-09-14');
  });

  it('selects a day with one click and opens it with two', async () => {
    const user = userEvent.setup();
    useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    const cell = (await screen.findByText('standup', { selector: 'a' })).closest('[data-day]');
    await user.click(cell as HTMLElement);

    // Apple's month answers "what is on the 14th" under the grid.
    expect(await screen.findByRole('region', { name: '2026-09-14 的日程' })).toBeInTheDocument();
    expect(locationRef.search).toContain('day=2026-09-14');

    await user.dblClick(cell as HTMLElement);
    expect(locationRef.search).toContain('scale=day');
  });

  it('draws the day as an hour grid, with the all-day row above it', async () => {
    useSeededWorkspace();
    renderPage('/insight?scale=day&anchor=2026-09-14');

    // The timed appointment is a block on its hour; the recorded session is
    // another; and the plans live in the all-day row, because a date is a day
    // rather than a slot.
    const column = await screen.findByRole('gridcell', { name: '9月14日 周一' });
    expect(within(column).getByRole('button', { name: /standup 11:00 – 12:00/ })).toBeInTheDocument();
    expect(
      within(column).getByRole('button', { name: /write the report 09:30 – 10:45/ }),
    ).toBeInTheDocument();
  });

  it('navigates by the size on screen, and the address says where', async () => {
    const user = userEvent.setup();
    useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    await screen.findByRole('heading', { level: 2, name: '2026年9月' });
    await user.click(screen.getByRole('button', { name: '下一个' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: '2026年10月' })).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: '周' }));
    expect(locationRef.search).toContain('scale=week');

    await user.click(screen.getByRole('button', { name: '今天' }));
    expect(locationRef.search).toContain('scale=week');
  });

  it('creates an appointment by clicking an empty slot', async () => {
    const user = userEvent.setup();
    const today = new Date();
    const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate(),
    ).padStart(2, '0')}`;
    const storage = useWorkspaceWith({});
    renderPage(`/insight?scale=day&anchor=${day}`);

    const column = await screen.findByRole('gridcell', {
      name: `${today.getMonth() + 1}月${today.getDate()}日 ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][today.getDay()]}`,
    });
    await user.click(column);

    // The dialog asks for a title and nothing else; the time is what was clicked.
    const field = await screen.findByLabelText('日程标题');
    await user.clear(field);
    await user.type(field, '周会');
    await user.click(screen.getByRole('button', { name: '添加' }));

    /*
     * An appointment is text: the title becomes an entry for that day and the
     * stamp under it is the moment — exactly what an Org user would have typed.
     */
    await waitFor(async () => {
      const paths = await storage.list('journal');
      expect(paths).toHaveLength(1);
      const text = (await storage.readText(paths[0] as string)) ?? '';
      expect(text).toContain('周会');
      expect(text).toMatch(/<2026-\d\d-\d\d \w{3} \d\d:00-/);
    });
  });

  it('shows a year as twelve months, and opens one', async () => {
    const user = userEvent.setup();
    useSeededWorkspace();
    renderPage('/insight?scale=year&anchor=2026-09-14');

    expect(await screen.findByRole('heading', { level: 2, name: '2026年' })).toBeInTheDocument();
    // The calendar's own region wraps the twelve months (`ADR-0288`).
    expect(
      screen.getAllByRole('region').filter((region) => region.getAttribute('aria-label') !== '日历'),
    ).toHaveLength(12);

    await user.click(screen.getByRole('button', { name: '3月' }));
    expect(locationRef.search).toContain('scale=month');
    expect(locationRef.search).toContain('anchor=2026-03-01');
  });

  it('moves an appointment to another day by dragging it in the month', async () => {
    /*
     * The month is a calendar too (`ADR-0033`): dragging an appointment from one
     * cell to another is the same write the day and week views make — one
     * timestamp in one file — and the time of day travels with the day.
     */
    const storage = useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    // The bar is a link inside the draggable wrapper: the link follows a click,
    // and the wrapper answers the drag.
    const appointment = (await screen.findByText('standup')).parentElement as HTMLElement;
    // `9月16日` is a Wednesday, two cells to the right.
    const target = screen.getByRole('gridcell', { name: '2026-09-16' });

    const data = new Map<string, string>();
    fireEvent.dragStart(appointment, {
      dataTransfer: {
        setData: (type: string, value: string) => data.set(type, value),
        getData: (type: string) => data.get(type) ?? '',
        effectAllowed: 'move',
      },
    });
    fireEvent.dragOver(target);
    fireEvent.drop(target, {
      dataTransfer: {
        setData: (type: string, value: string) => data.set(type, value),
        getData: (type: string) => data.get(type) ?? '',
      },
    });

    await waitFor(async () => {
      await expect(storage.readText('notes/plan.org')).resolves.toContain(
        '<2026-09-16 Wed 11:00-12:00>',
      );
    });
    // The day it came from is left without the stamp it no longer has.
    const text = (await storage.readText('notes/plan.org')) ?? '';
    expect(text).not.toContain('<2026-09-14');
  });

  it('does not drag what the file does not own', async () => {
    /*
     * A plan belongs to a task's planning line and a deadline is a promise; the
     * month draws them, and answers no drag (`ADR-0033`).
     */
    useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    // The plan is drawn in two cells (it has a start day and a due day), so the
    // first bar is enough: none of them may answer a drag.
    const plan = (await screen.findAllByText('write the report'))[0]?.parentElement;

    expect(plan).toHaveAttribute('draggable', 'false');
  });

  it('switches a source off from the calendar list', async () => {
    const user = userEvent.setup();
    useSeededWorkspace();
    renderPage('/insight?scale=month&anchor=2026-09-01');

    await screen.findByText('standup', { selector: 'a' });
    await user.click(screen.getByRole('checkbox', { name: '日程' }));

    // The choice is a fact about reading these notes, so it goes to the
    // workspace rather than to this window.
    await waitFor(() =>
      expect(workspaceRef.current?.updateSettings).toHaveBeenCalledWith({
        calendarSources: ['planned', 'deadline', 'recorded'],
      }),
    );
  });
});
