import { describe, expect, it } from 'vitest';
import {
  createJournalEntry,
  resolveJournalBucket,
  type JournalGranularity,
} from '@orgdown/orgdown-core';
import type {
  JournalEntryRef,
  WorkspaceClockRecord,
  WorkspaceTask,
} from '@/entities/journal-entry/api/journal-repository';
import {
  bucketsInWeek,
  formatTrackedMinutes,
  weekStats,
  type ReviewWeek,
} from './week-stats';

const WEEK: ReviewWeek = { start: '2026-09-14', end: '2026-09-20' };

/** A local moment. */
const at = (year: number, month: number, day: number, hour = 9): Date =>
  new Date(year, month - 1, day, hour);

/** An entry, as the repository would hand it over. */
const entry = (id: string, day: string, granularity: JournalGranularity = 'weekly'): JournalEntryRef => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(at(year as number, month as number, date as number), granularity);
  const draft = createJournalEntry(`记录 ${id}`, {
    id,
    now: at(year as number, month as number, date as number).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return {
    bucket,
    entry: { ...draft, properties: new Map(), day, planning: null, headlineLevel: 1 },
  };
};

/** A task with a deadline on a given day. */
const taskDue = (id: string, day: string | null): WorkspaceTask => ({
  kind: 'journal',
  id,
  label: 'label',
  day: '2026-09-14',
  steps: [],
  task: {
    text: id,
    done: false,
    partial: false,
    state: 'open',
    keyword: null,
    lineIndex: 1,
    kind: 'checkbox',
    priority: null,
    scheduled: null,
    deadline: day === null ? null : { day, repeater: null },
    closed: null,
    parked: false,
    parentLineIndex: null,
  },
});

/** A recorded interval. */
const clock = (startedAt: Date, minutes: number): WorkspaceClockRecord => ({
  kind: 'journal',
  id: 'entry',
  label: 'label',
  text: 'something',
  startedAt,
  endedAt: new Date(startedAt.getTime() + minutes * 60_000),
  minutes,
  running: false,
});

describe('bucketsInWeek', () => {
  it('reads the week’s own file when the journal is filed by week', () => {
    const buckets = [
      resolveJournalBucket(at(2026, 9, 21), 'weekly'),
      resolveJournalBucket(at(2026, 9, 14), 'weekly'),
      resolveJournalBucket(at(2026, 9, 7), 'weekly'),
    ];

    expect(bucketsInWeek(buckets, WEEK, 'weekly').map((bucket) => bucket.id)).toEqual(['2026-09-14']);
  });

  it('still finds the week inside a month file', () => {
    // Filed by month, every week of September lives in one file: asking for the
    // week's own id would find nothing.
    const buckets = [
      resolveJournalBucket(at(2026, 10, 1), 'monthly'),
      resolveJournalBucket(at(2026, 9, 1), 'monthly'),
    ];

    expect(bucketsInWeek(buckets, WEEK, 'monthly').map((bucket) => bucket.id)).toEqual(['2026-09-01']);
  });

  it('keeps the order it was given', () => {
    const buckets = [
      resolveJournalBucket(at(2026, 9, 20), 'daily'),
      resolveJournalBucket(at(2026, 9, 14), 'daily'),
      resolveJournalBucket(at(2026, 9, 15), 'daily'),
    ];

    expect(bucketsInWeek(buckets, WEEK, 'daily').map((bucket) => bucket.id)).toEqual([
      '2026-09-20',
      '2026-09-14',
      '2026-09-15',
    ]);
  });
});

describe('weekStats', () => {
  it('counts the week’s records, its minutes and its promises', () => {
    const stats = weekStats(
      [entry('a', '2026-09-14'), entry('b', '2026-09-16'), entry('c', '2026-09-21')],
      [clock(at(2026, 9, 15, 10), 45), clock(at(2026, 9, 22, 10), 30)],
      {
        open: [taskDue('due-open', '2026-09-18'), taskDue('due-later', '2026-09-25')],
        done: [taskDue('due-done', '2026-09-19')],
      },
      WEEK,
    );

    expect(stats).toEqual({
      records: 2,
      trackedMinutes: 45,
      promisesDone: 1,
      promisesTotal: 2,
    });
  });

  it('counts an entry with no day of its own under the file it was found in', () => {
    const ref = entry('no-day', '2026-09-15');
    const stats = weekStats(
      [{ ...ref, entry: { ...ref.entry, day: '' } }],
      [],
      { open: [], done: [] },
      { start: '2026-09-14', end: '2026-09-20' },
    );

    expect(stats.records).toBe(1);
  });

  it('says nothing about a week with nothing in it', () => {
    expect(weekStats([], [], { open: [], done: [] }, WEEK)).toEqual({
      records: 0,
      trackedMinutes: 0,
      promisesDone: 0,
      promisesTotal: 0,
    });
  });
});

describe('formatTrackedMinutes', () => {
  it('writes the durations a reader would say out loud', () => {
    expect(formatTrackedMinutes(0)).toBe('0');
    expect(formatTrackedMinutes(45)).toBe('45 分');
    expect(formatTrackedMinutes(180)).toBe('3 小时');
    expect(formatTrackedMinutes(200)).toBe('3 小时 20 分');
  });
});
