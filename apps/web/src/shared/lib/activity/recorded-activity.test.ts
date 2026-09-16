import { describe, expect, it } from 'vitest';
import { activitySampleLine, type ActivitySample } from '@orgdown/orgdown-core';
import { createMemoryStorage } from '@/shared/lib/storage';
import {
  DISMISSED_ACTIVITY_FILE,
  appLabelOf,
  describeRecordedDay,
  dismissRecordedSegment,
  parseDismissals,
  readRecordedActivity,
  unaccountedSegments,
} from './recorded-activity';

/** A sample, at a local time on the day these tests use. */
const sample = (hour: number, minute: number, app: string, extra: Partial<ActivitySample> = {}) => ({
  at: new Date(2026, 8, 16, hour, minute, 0).toISOString(),
  app,
  idle: false,
  ...extra,
});

/** A file holding one day of samples. */
const dayFile = (samples: readonly ActivitySample[]): string =>
  samples.map((entry) => activitySampleLine(entry)).join('');

/**
 * The samples a recorder would really have left behind: one every five minutes.
 *
 * Sparse samples are not a day — a gap longer than three heartbeats means the
 * record stopped, and the reader is entitled to treat it that way.
 */
const beats = (fromHour: number, fromMinute: number, toHour: number, toMinute: number, app: string) => {
  const start = new Date(2026, 8, 16, fromHour, fromMinute, 0).getTime();
  const end = new Date(2026, 8, 16, toHour, toMinute, 0).getTime();
  const samples: ActivitySample[] = [];
  for (let moment = start; moment <= end; moment += 5 * 60 * 1000) {
    samples.push({ at: new Date(moment).toISOString(), app, idle: false });
  }
  return samples;
};

/** The moment the tests read the day at. */
const NOON = new Date(2026, 8, 16, 12, 0, 0);

/** A moment on the same day as the samples. */
const at = (hour: number, minute: number): Date => new Date(2026, 8, 16, hour, minute, 0);

describe('readRecordedActivity', () => {
  it('says there is no record when the shell never wrote one', async () => {
    const storage = createMemoryStorage();

    await expect(readRecordedActivity(storage, { day: '2026-09-16', now: NOON })).resolves.toEqual({
      recorded: false,
      segments: [],
    });
  });

  it('folds the day into the stretches worth offering, longest first', async () => {
    const storage = createMemoryStorage({
      '.orgdown/activity/2026-09-16.jsonl': dayFile([
        ...beats(9, 0, 9, 30, 'com.apple.dt.Xcode'),
        ...beats(9, 32, 9, 45, 'firefox'),
      ]),
    });

    const day = await readRecordedActivity(storage, { day: '2026-09-16', now: NOON });

    expect(day.recorded).toBe(true);
    expect(day.segments.map((segment) => [segment.app, segment.minutes])).toEqual([
      ['com.apple.dt.Xcode', 32],
      // 9:32 → 9:42: the last heartbeat the record has, not the moment it is read.
      ['firefox', 10],
    ]);
  });

  it('reads a record that was written by hand and left a torn line', async () => {
    const storage = createMemoryStorage({
      '.orgdown/activity/2026-09-16.jsonl': `${dayFile([sample(9, 0, 'firefox')])}{"at":"2026-09-16T0`,
    });

    const day = await readRecordedActivity(storage, { day: '2026-09-16', now: at(9, 5) });

    expect(day.recorded).toBe(true);
    expect(day.segments).toHaveLength(1);
  });
});

describe('“not this one” is remembered', () => {
  it('stops offering a stretch once it was set aside', async () => {
    const storage = createMemoryStorage({
      '.orgdown/activity/2026-09-16.jsonl': dayFile(beats(9, 0, 9, 30, 'firefox')),
    });
    const first = await readRecordedActivity(storage, { day: '2026-09-16', now: at(9, 33) });
    const [segment] = first.segments;
    expect(segment).toBeDefined();

    await dismissRecordedSegment(storage, { key: segment?.key ?? '', now: at(9, 33) });

    const second = await readRecordedActivity(storage, { day: '2026-09-16', now: at(9, 33) });
    expect(second.segments).toEqual([]);
    await expect(storage.readText(DISMISSED_ACTIVITY_FILE)).resolves.toContain(segment?.key ?? '');
  });

  it('forgets a dismissal from outside the window the record is kept for', async () => {
    const storage = createMemoryStorage({
      [DISMISSED_ACTIVITY_FILE]: JSON.stringify({
        version: 1,
        dismissed: { old: '2026-01-01T00:00:00.000Z', recent: '2026-09-15T00:00:00.000Z' },
      }),
    });

    await dismissRecordedSegment(storage, { key: 'another', now: NOON });

    const kept = parseDismissals(await storage.readText(DISMISSED_ACTIVITY_FILE));
    expect([...kept.keys()].sort()).toEqual(['another', 'recent']);
  });

  it('reads a broken dismissal file as "nothing set aside"', () => {
    // The worst a broken file can do is offer a stretch again.
    expect(parseDismissals('{ not json').size).toBe(0);
    expect(parseDismissals('{"dismissed":[]}').size).toBe(0);
    expect(parseDismissals(null).size).toBe(0);
  });
});

describe('unaccountedSegments', () => {
  const segment = (start: Date, end: Date) => ({
    app: 'firefox',
    windowTitle: null,
    start: start.toISOString(),
    end: end.toISOString(),
    minutes: Math.round((end.getTime() - start.getTime()) / 60_000),
    key: `${start.getTime()}`,
  });

  it('keeps the stretches no clock covers', () => {
    const segments = [segment(at(9, 0), at(9, 30)), segment(at(10, 0), at(10, 30))];

    expect(unaccountedSegments(segments, [{ startedAt: at(9, 15), endedAt: at(10, 15) }], NOON)).toEqual(
      [],
    );
    expect(unaccountedSegments(segments, [{ startedAt: at(9, 0), endedAt: at(9, 30) }], NOON)).toEqual([
      segments[1],
    ]);
  });

  it('counts a clock that is still running up to now', () => {
    const segments = [segment(at(11, 0), at(11, 30))];

    expect(unaccountedSegments(segments, [{ startedAt: at(10, 0), endedAt: null }], NOON)).toEqual([]);
  });

  it('offers everything when nothing has been clocked', () => {
    const segments = [segment(at(11, 0), at(11, 30))];

    expect(unaccountedSegments(segments, [], NOON)).toEqual(segments);
  });
});

describe('appLabelOf', () => {
  const segment = { app: 'com.apple.dt.Xcode', windowTitle: null };

  it('reads a bundle identifier as the name of the application', () => {
    expect(appLabelOf({ ...segment, minutes: 30, start: '', end: '', key: 'k' })).toBe('Xcode');
  });

  it('prefers the window title when the platform gave one', () => {
    expect(
      appLabelOf({
        ...segment,
        windowTitle: '间隔重复 - 维基百科',
        minutes: 30,
        start: '',
        end: '',
        key: 'k',
      }),
    ).toBe('间隔重复 - 维基百科');
  });

  it('says so when nothing was learned, rather than inventing a name', () => {
    expect(appLabelOf({ ...segment, app: null, minutes: 30, start: '', end: '', key: 'k' })).toBe(
      '没有认出来的应用',
    );
  });
});

describe('describeRecordedDay', () => {
  const oneSegment = {
    recorded: true,
    segments: [
      {
        app: 'com.apple.dt.Xcode',
        windowTitle: null,
        start: at(10, 0).toISOString(),
        end: at(10, 45).toISOString(),
        minutes: 45,
        key: 'k',
      },
    ],
  };

  it('says it is off when the switch is off, whatever the record holds', () => {
    // The switch is the promise: a file from before it was turned off is not an
    // answer about now.
    expect(describeRecordedDay(oneSegment, { enabled: false })).toBe(
      '现在是关着的：窗口里不会记录任何东西。',
    );
  });

  it('says plainly when nothing has been recorded yet', () => {
    expect(describeRecordedDay({ recorded: false, segments: [] }, { enabled: true })).toBe(
      '今天还没有记录。桌面应用开着的时候才会记。',
    );
  });

  it('names the count and the last stretch it saw', () => {
    expect(describeRecordedDay(oneSegment, { enabled: true })).toBe(
      '今天已记下 1 段，最近一段 10:00–10:45（Xcode）。',
    );
  });
});
