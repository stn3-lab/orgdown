import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_HEARTBEAT_MS,
  activityDayOf,
  activityDaysToPrune,
  activityFileOf,
  activitySampleLine,
  parseActivitySample,
  recordedSegments,
  shouldRecordSample,
  type ActivitySample,
} from './activity.ts';

/** A sample, with the three fields a test cares about spelled out. */
const sample = (at: string, app: string | null, extra: Partial<ActivitySample> = {}): ActivitySample => ({
  at,
  app,
  idle: false,
  ...extra,
});

/** A moment, as the file writes it. */
const at = (hour: number, minute: number): string =>
  new Date(2026, 8, 16, hour, minute, 0).toISOString();

/**
 * The samples a recorder would really have left behind.
 *
 * Five minutes apart, which is the heartbeat: a record with samples half an hour
 * apart is a record that stopped, and a fold that treated those as one sitting
 * would credit time the application was not even running for.
 */
const beats = (fromHour: number, fromMinute: number, toHour: number, toMinute: number, app: string) => {
  const start = new Date(2026, 8, 16, fromHour, fromMinute).getTime();
  const end = new Date(2026, 8, 16, toHour, toMinute).getTime();
  const samples: ActivitySample[] = [];
  for (let moment = start; moment <= end; moment += 5 * 60 * 1000) {
    samples.push(sample(new Date(moment).toISOString(), app));
  }
  return samples;
};

describe('the shape of the record', () => {
  it('names a day in the reader’s own timezone', () => {
    // The journal is bucketed by the local day (`ADR-0007`), and a record that
    // filed 23:30 into tomorrow would not line up with the day it belongs to.
    expect(activityDayOf(new Date(2026, 8, 16, 23, 30))).toBe('2026-09-16');
    expect(activityDayOf(new Date(2026, 8, 16, 0, 5))).toBe('2026-09-16');
  });

  it('puts a day’s samples in one file, beside the workspace', () => {
    expect(activityFileOf('2026-09-16')).toBe('.orgdown/activity/2026-09-16.jsonl');
  });

  it('writes a line that says only what was learned', () => {
    expect(activitySampleLine(sample(at(10, 0), 'com.apple.dt.Xcode'))).toBe(
      `{"at":"${at(10, 0)}","app":"com.apple.dt.Xcode","idle":false}\n`,
    );
    expect(
      activitySampleLine(
        sample(at(10, 5), 'firefox', { windowTitle: '间隔重复 - 维基百科', idle: true }),
      ),
    ).toBe(
      `{"at":"${at(10, 5)}","app":"firefox","windowTitle":"间隔重复 - 维基百科","idle":true}\n`,
    );
    expect(activitySampleLine(sample(at(10, 10), null, { withheld: true }))).toBe(
      `{"at":"${at(10, 10)}","app":null,"idle":false,"withheld":true}\n`,
    );
  });

  it('reads a line back, and survives the ones it did not write', () => {
    expect(parseActivitySample(activitySampleLine(sample(at(10, 0), 'firefox')))).toEqual({
      at: at(10, 0),
      app: 'firefox',
      idle: false,
    });
    // A crash mid-write, a hand edit, an empty line: none of them may stop the
    // rest of the day from being read.
    expect(parseActivitySample('{"at":"2026-09-16T10:0')).toBeNull();
    expect(parseActivitySample('')).toBeNull();
    expect(parseActivitySample('[]')).toBeNull();
    expect(parseActivitySample('{"app":"firefox"}')).toBeNull();
  });
});

describe('when a sample is worth writing', () => {
  it('always writes the first one', () => {
    expect(shouldRecordSample(null, sample(at(10, 0), 'firefox'))).toBe(true);
  });

  it('says nothing when nothing changed, until the heartbeat', () => {
    const first = sample(at(10, 0), 'firefox');
    expect(shouldRecordSample(first, sample(at(10, 1), 'firefox'))).toBe(false);
    // Still the same, five minutes later: the beat is what says "still here".
    expect(
      shouldRecordSample(first, sample(new Date(Date.parse(at(10, 0)) + ACTIVITY_HEARTBEAT_MS).toISOString(), 'firefox')),
    ).toBe(true);
  });

  it('writes when the application or the idle state changed', () => {
    const first = sample(at(10, 0), 'firefox');
    expect(shouldRecordSample(first, sample(at(10, 1), 'com.apple.dt.Xcode'))).toBe(true);
    expect(shouldRecordSample(first, sample(at(10, 1), 'firefox', { idle: true }))).toBe(true);
  });

  it('writes rather than drops when a clock cannot be read', () => {
    // A record lost because the moment was strange is worse than a duplicate.
    expect(shouldRecordSample(sample('not a time', 'firefox'), sample(at(10, 1), 'firefox'))).toBe(
      true,
    );
  });
});

describe('folding a day into stretches', () => {
  it('meets one stretch where the next one begins', () => {
    const segments = recordedSegments(
      [...beats(10, 0, 10, 45, 'com.apple.dt.Xcode'), ...beats(10, 45, 11, 0, 'firefox')],
      { now: new Date(2026, 8, 16, 11, 0) },
    );

    expect(segments).toEqual([
      {
        app: 'com.apple.dt.Xcode',
        windowTitle: null,
        start: at(10, 0),
        end: at(10, 45),
        minutes: 45,
        key: `${Date.parse(at(10, 0))}`,
      },
      {
        app: 'firefox',
        windowTitle: null,
        start: at(10, 45),
        end: at(11, 0),
        minutes: 15,
        key: `${Date.parse(at(10, 45))}`,
      },
    ]);
  });

  it('is not work while the machine was left alone', () => {
    const segments = recordedSegments(
      [
        ...beats(10, 0, 10, 40, 'com.apple.dt.Xcode'),
        sample(at(10, 45), 'com.apple.dt.Xcode', { idle: true }),
        sample(at(10, 50), 'com.apple.dt.Xcode'),
        sample(at(10, 55), 'com.apple.dt.Xcode'),
        sample(at(11, 0), 'com.apple.dt.Xcode'),
      ],
      { now: new Date(2026, 8, 16, 11, 0) },
    );

    expect(segments.map((segment) => [segment.start, segment.end, segment.minutes])).toEqual([
      [at(10, 0), at(10, 45), 45],
      [at(10, 50), at(11, 0), 10],
    ]);
  });

  it('ends a stretch at a gap, because the record stopped', () => {
    // The application was closed between the two: one sitting, then another.
    const segments = recordedSegments(
      [...beats(10, 0, 10, 20, 'firefox'), ...beats(11, 0, 11, 30, 'firefox')],
      { now: new Date(2026, 8, 16, 11, 33) },
    );

    expect(segments).toEqual([
      {
        app: 'firefox',
        windowTitle: null,
        start: at(11, 0),
        end: new Date(2026, 8, 16, 11, 33).toISOString(),
        minutes: 33,
        key: `${Date.parse(at(11, 0))}`,
      },
      {
        app: 'firefox',
        windowTitle: null,
        start: at(10, 0),
        end: at(10, 20),
        minutes: 20,
        key: `${Date.parse(at(10, 0))}`,
      },
    ]);
  });

  it('does not credit the time since a record stopped', () => {
    /*
     * The last sample of a record that is still being written is a few minutes
     * old, and the stretch runs to `now`. A last sample hours old means the
     * application was closed — reading that to `now` would invent an afternoon.
     */
    const beats = [sample(at(9, 0), 'firefox'), sample(at(9, 5), 'firefox')];

    const running = recordedSegments(beats, { now: new Date(2026, 8, 16, 9, 7) });
    const stopped = recordedSegments(beats, { now: new Date(2026, 8, 16, 12, 0) });

    expect(running[0]?.end).toBe(new Date(2026, 8, 16, 9, 7).toISOString());
    expect(stopped[0]?.end).toBe(at(9, 5));
    expect(stopped[0]?.minutes).toBe(5);
  });

  it('leaves out the stretches too short to be a sitting', () => {
    const segments = recordedSegments(
      [sample(at(10, 0), 'firefox'), sample(at(10, 2), 'com.apple.dt.Xcode')],
      { now: new Date(2026, 8, 16, 10, 3) },
    );

    expect(segments).toEqual([]);
  });

  it('keeps a stretch of an application the deny list hid out of it', () => {
    // The withheld sample is not a stretch of its own, and it ends the one
    // before it: the record says it may not look, and says nothing else.
    const segments = recordedSegments(
      [
        ...beats(10, 0, 10, 25, 'firefox'),
        sample(at(10, 30), null, { withheld: true }),
        sample(at(10, 40), 'firefox'),
        sample(at(10, 45), 'firefox'),
        sample(at(10, 50), 'firefox'),
        sample(at(10, 55), 'firefox'),
      ],
      { now: new Date(2026, 8, 16, 11, 0) },
    );

    expect(segments.map((segment) => [segment.app, segment.minutes])).toEqual([
      ['firefox', 30],
      ['firefox', 20],
    ]);
  });

  it('carries the window title when the platform gave one', () => {
    const segments = recordedSegments(
      [sample(at(10, 0), 'firefox', { windowTitle: '间隔重复 - 维基百科' })],
      { now: new Date(2026, 8, 16, 10, 5) },
    );

    expect(segments[0]?.windowTitle).toBe('间隔重复 - 维基百科');
  });
});

describe('how long the raw record is kept', () => {
  it('keeps the window and deletes everything older', () => {
    const days = ['2026-08-16', '2026-08-17', '2026-08-18', '2026-09-16'];

    expect(activityDaysToPrune(days, '2026-09-16', 30)).toEqual(['2026-08-16', '2026-08-17']);
    expect(activityDaysToPrune(days, '2026-09-16', 31)).toEqual(['2026-08-16']);
  });

  it('never deletes a name that is not a day', () => {
    expect(activityDaysToPrune(['notes', '2026-09-16.bak', '2026-13-01'], '2026-09-16', 1)).toEqual(
      [],
    );
  });

  it('deletes nothing when today is not a day', () => {
    expect(activityDaysToPrune(['2026-08-16'], 'not a day', 30)).toEqual([]);
  });
});
