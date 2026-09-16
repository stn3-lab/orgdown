import { describe, expect, it } from 'vitest';
import type { CalendarItem } from './calendar';
import type {
  WorkspaceClockRecord,
  WorkspaceStampRecord,
  WorkspaceTask,
} from '@/entities/journal-entry/api/journal-repository';
import {
  addDays,
  addMonths,
  buildYear,
  buildDays,
  dayLabel,
  dayOf,
  eventItems,
  importedItems,
  isAllDay,
  layoutOverlaps,
  monthGridRange,
  monthLabel,
  plannedItems,
  recordedItems,
  snapMinutes,
  startOfWeek,
  toWeeks,
  visibleItems,
  boxOf,
} from './calendar';

/** A task written in the journal. */
const task = (
  text: string,
  dates: { readonly scheduled?: string; readonly deadline?: string } = {},
): WorkspaceTask => ({
  kind: 'journal',
  id: 'entry-1',
  label: text,
  day: '2026-09-07',
  steps: [],
  task: {
    text,
    done: false,
    partial: false,
    state: 'open',
    keyword: 'TODO',
    lineIndex: 0,
    kind: 'headline',
    priority: null,
    scheduled: dates.scheduled === undefined ? null : { day: dates.scheduled, repeater: null },
    deadline: dates.deadline === undefined ? null : { day: dates.deadline, repeater: null },
    closed: null,
    parked: false,
    parentLineIndex: null,
  },
});

/** One recorded interval. */
const record = (
  startedAt: Date,
  endedAt: Date | null,
  minutes: number,
  running = false,
): WorkspaceClockRecord => ({
  kind: 'journal',
  id: 'entry-1',
  label: 'First line',
  text: 'write the report',
  startedAt,
  endedAt,
  minutes,
  running,
});

/** A timed item, as the grid receives it. */
const eventFixture = (
  title: string,
  startMinutes: number | null = 9 * 60,
  endMinutes: number | null = 10 * 60,
): CalendarItem => ({
  id: `event:${title}`,
  title,
  day: '2026-09-14',
  source: 'event',
  label: '事件',
  startMinutes,
  endMinutes,
  minutes: startMinutes === null ? 0 : (endMinutes ?? startMinutes) - startMinutes,
  tone: 'event',
  href: '/notes/plan',
  running: false,
  stamp: { kind: 'note', id: 'plan', lineIndex: 1, column: 0 },
});

describe('day arithmetic', () => {
  it('moves by days and months', () => {
    expect(addDays('2026-09-14', 1)).toBe('2026-09-15');
    expect(addDays('2026-09-01', -1)).toBe('2026-08-31');
    expect(addMonths('2026-09-14', 1)).toBe('2026-10-14');
    // A day that does not exist in the target month lands on the last one.
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
  });

  it('starts the week on Monday, which is where the journal starts it', () => {
    expect(startOfWeek('2026-09-14')).toBe('2026-09-14');
    expect(startOfWeek('2026-09-20')).toBe('2026-09-14');
    expect(startOfWeek('2026-09-21')).toBe('2026-09-21');
  });

  it('draws a month as whole weeks', () => {
    // September 2026 starts on a Tuesday and ends on a Wednesday, so the grid
    // reaches back into August and forward into October.
    const range = monthGridRange('2026-09-14');

    expect(range.from).toBe('2026-08-31');
    expect(range.to).toBe('2026-10-12');
    expect(toWeeks(buildDays(range, { items: [] }))).toHaveLength(6);
  });

  it('names months and days the way a person reads them', () => {
    expect(monthLabel('2026-09-14')).toBe('2026年9月');
    expect(dayLabel('2026-09-14')).toBe('9月14日 周一');
  });

  it('writes a date back to the day it names', () => {
    expect(dayOf(new Date(2026, 8, 4))).toBe('2026-09-04');
  });
});

describe('plannedItems', () => {
  it('puts a plan and a promise on their own days', () => {
    const items = plannedItems([task('write the report', {
      scheduled: '2026-09-18',
      deadline: '2026-09-21',
    })], { from: '2026-09-01', to: '2026-10-01' });

    expect(items.map((item) => [item.day, item.label, item.tone])).toEqual([
      ['2026-09-18', '计划', 'planned'],
      ['2026-09-21', '截止', 'deadline'],
    ]);
    // Both are the same task, so both lead back to the same file.
    expect(items[0]?.href).toBe('/timeline?entry=entry-1');
    expect(items[0]?.id).not.toBe(items[1]?.id);
  });

  it('leaves out what falls outside the range', () => {
    const items = plannedItems([task('next month', { deadline: '2026-10-02' })], {
      from: '2026-09-01',
      to: '2026-10-01',
    });

    expect(items).toEqual([]);
  });
});

describe('recordedItems', () => {
  it('files an interval under the day it began', () => {
    const items = recordedItems(
      [record(new Date(2026, 8, 14, 9, 30), new Date(2026, 8, 14, 10, 45), 75)],
      { from: '2026-09-14', to: '2026-09-15' },
    );

    expect(items).toHaveLength(1);
    expect(items[0]?.label).toBe('实际');
    expect(items[0]?.startMinutes).toBe(570);
    expect(items[0]?.endMinutes).toBe(645);
    expect(items[0]?.minutes).toBe(75);
    expect(items[0]?.href).toBe('/timeline?entry=entry-1');
  });

  it('links a record kept in a note to the note', () => {
    const items = recordedItems(
      [
        {
          ...record(new Date(2026, 8, 14, 9, 0), null, 20, true),
          kind: 'note',
          id: 'plan',
        },
      ],
      { from: '2026-09-14', to: '2026-09-15' },
    );

    expect(items[0]?.href).toBe('/notes/plan');
    expect(items[0]?.running).toBe(true);
    expect(items[0]?.endMinutes).toBeNull();
  });
});

describe('importedItems', () => {
  /** One event as the bridge hands it over. */
  const feedEvent = (
    uid: string,
    day: string,
    startMinutes: number | null,
    endMinutes: number | null,
  ) => ({ uid, summary: `feed ${uid}`, location: null, description: null, day, startMinutes, endMinutes });

  it('draws a subscribed calendar as its own source', () => {
    const items = importedItems([feedEvent('one', '2026-09-14', 9 * 60, 10 * 60)], {
      from: '2026-09-01',
      to: '2026-10-01',
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'feed one',
      day: '2026-09-14',
      source: 'imported',
      tone: 'imported',
      label: '订阅',
      startMinutes: 540,
      endMinutes: 600,
      minutes: 60,
      running: false,
    });
  });

  it('leaves an imported event nothing to open and nothing to drag', () => {
    // A subscription is somebody else's calendar passing through: there is no
    // document behind it, and no stamp of the user's to rewrite (`ADR-0037`).
    const [item] = importedItems([feedEvent('one', '2026-09-14', 9 * 60, 10 * 60)], {
      from: '2026-09-01',
      to: '2026-10-01',
    });

    expect(item?.href).toBe('');
    expect(item?.stamp).toBeNull();
  });

  it('keeps the window, and keeps an all-day event a day rather than a slot', () => {
    const items = importedItems(
      [
        feedEvent('inside', '2026-09-14', null, null),
        feedEvent('outside', '2026-08-31', 9 * 60, 10 * 60),
      ],
      { from: '2026-09-01', to: '2026-10-01' },
    );

    expect(items.map((item) => item.id.split(':')[1])).toEqual(['inside']);
    expect(isAllDay(items[0] as CalendarItem)).toBe(true);
  });
});

describe('buildDays', () => {
  it('reads a day in the order it is lived: plans, then events, then what happened', () => {
    const range = { from: '2026-09-14', to: '2026-09-16' };
    const appointment: WorkspaceStampRecord = {
      kind: 'note',
      id: 'week',
      label: 'Week',
      title: 'standup',
      day: '2026-09-14',
      startMinutes: 9 * 60 + 30,
      endMinutes: 10 * 60 + 30,
      lineIndex: 1,
      column: 2,
      calendarUid: null,
    };
    const days = buildDays(range, {
      items: [
        ...plannedItems([task('write the report', { deadline: '2026-09-14' })], range),
        ...eventItems([appointment], range),
        ...recordedItems([record(new Date(2026, 8, 14, 11, 0), null, 30, true)], range),
      ],
      written: new Map([['2026-09-14', 3]]),
      today: '2026-09-15',
    });

    expect(days).toHaveLength(2);
    expect(days[0]?.date).toBe(14);
    expect(days[0]?.isToday).toBe(false);
    expect(days[0]?.items.map((item) => item.source)).toEqual([
      'planned',
      'event',
      'recorded',
    ]);
    expect(days[0]?.items.map((item) => item.label)).toEqual(['截止', '事件', '实际']);
    expect(days[0]?.recordedMinutes).toBe(30);
    expect(days[0]?.written).toBe(3);
    expect(days[1]?.day).toBe('2026-09-15');
    expect(days[1]?.isToday).toBe(true);
    expect(days[1]?.items).toEqual([]);
  });

  it('builds a day that has nothing on it', () => {
    const [day] = buildDays({ from: '2026-09-14', to: '2026-09-15' }, { items: [] });

    expect(day?.written).toBe(0);
    expect(day?.recordedMinutes).toBe(0);
  });
});

describe('snapMinutes', () => {
  it('snaps to the quarter hour a calendar is drawn in', () => {
    expect(snapMinutes(9 * 60 + 7)).toBe(9 * 60);
    expect(snapMinutes(9 * 60 + 8)).toBe(9 * 60 + 15);
    expect(snapMinutes(-20)).toBe(0);
    expect(snapMinutes(24 * 60 + 30)).toBe(24 * 60);
  });
});

describe('isAllDay', () => {
  it('is everything that names a day rather than an hour', () => {
    const plan = { ...eventFixture('a plan'), startMinutes: null, endMinutes: null };
    expect(isAllDay(plan)).toBe(true);
    expect(isAllDay(eventFixture('a meeting'))).toBe(false);
  });
});

describe('layoutOverlaps', () => {
  it('gives each overlapping event its own column', () => {
    const laid = layoutOverlaps([
      eventFixture('first', 9 * 60, 10 * 60),
      eventFixture('second', 9 * 60 + 30, 10 * 60 + 30),
      eventFixture('third', 11 * 60, 12 * 60),
    ]);
    const byTitle = new Map(laid.map((entry) => [entry.item.title, entry]));

    // The two that overlap share the width; the one after them has the day to
    // itself — which is what "two events at nine" has to look like.
    expect(byTitle.get('first')?.columns).toBe(2);
    expect(byTitle.get('second')?.columns).toBe(2);
    expect(byTitle.get('first')?.column).not.toBe(byTitle.get('second')?.column);
    expect(byTitle.get('third')?.columns).toBe(1);
  });

  it('reuses a column once the event in it has ended', () => {
    const laid = layoutOverlaps([
      eventFixture('first', 9 * 60, 10 * 60),
      eventFixture('second', 9 * 60 + 30, 10 * 60 + 30),
      eventFixture('third', 10 * 60 + 15, 11 * 60),
    ]);
    const byTitle = new Map(laid.map((entry) => [entry.item.title, entry]));

    // All three touch through the middle one, so they share one cluster, but the
    // last one may take the column the first one left.
    expect(byTitle.get('third')?.columns).toBe(2);
  });

  it('leaves all-day items out of the grid', () => {
    const laid = layoutOverlaps([
      { ...eventFixture('a plan'), startMinutes: null, endMinutes: null },
      eventFixture('a meeting', 9 * 60, 10 * 60),
    ]);

    expect(laid.map((entry) => entry.item.title)).toEqual(['a meeting']);
  });
});

describe('validated items and the year', () => {
  it('keeps only the sources that are switched on', () => {
    const items = [
      eventFixture('a meeting', 9 * 60, 10 * 60),
      { ...eventFixture('a plan'), tone: 'planned' as const },
    ];

    expect(visibleItems(items, ['event']).map((item) => item.title)).toEqual(['a meeting']);
    expect(visibleItems(items, ['event', 'planned'])).toHaveLength(2);
  });

  it('draws twelve months, shaded where the days have something', () => {
    const months = buildYear(2026, {
      today: '2026-09-14',
      counts: new Map([['2026-09-14', 3]]),
    });

    expect(months).toHaveLength(12);
    expect(months[8]?.label).toBe('9月');
    expect(months[8]?.isCurrent).toBe(true);
    expect(months[8]?.days.find((day) => day.day === '2026-09-14')?.items).toBe(3);
    expect(months[0]?.isCurrent).toBe(false);
  });
});

describe('boxOf', () => {
  it('turns times into the pixels the grid draws', () => {
    const box = boxOf(eventFixture('a meeting', 9 * 60, 10 * 60), 48);

    expect(box.top).toBe(9 * 48);
    expect(box.height).toBe(48);
  });

  it('never draws a block thinner than a target', () => {
    expect(boxOf(eventFixture('a moment', 9 * 60, 9 * 60), 48).height).toBe(30);
  });
});
