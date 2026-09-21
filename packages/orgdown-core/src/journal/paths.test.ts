import { describe, expect, it } from 'vitest';
import {
  DEFAULT_JOURNAL_GRANULARITY,
  compareJournalBucketsDescending,
  parseJournalBucketPath,
  resolveJournalBucket,
  toJournalBucketsDescending,
  unreadableJournalFiles,
  type JournalGranularity,
} from './paths.ts';

const ALL_GRANULARITIES = ['daily', 'weekly', 'monthly', 'yearly'] as const;

describe('resolveJournalBucket', () => {
  it('names a daily bucket after the day itself', () => {
    const bucket = resolveJournalBucket(new Date(2026, 8, 13, 19, 20), 'daily');

    expect(bucket.id).toBe('2026-09-13');
    expect(bucket.path).toBe('journal/2026/2026-09-13.org');
    expect(bucket.start.getHours()).toBe(0);
    expect(bucket.start.getDate()).toBe(13);
  });

  it('names every coarser bucket after the first day of the period', () => {
    const instant = new Date(2026, 8, 13);

    expect(resolveJournalBucket(instant, 'weekly').path).toBe('journal/2026/2026-09-07.org');
    expect(resolveJournalBucket(instant, 'monthly').path).toBe('journal/2026/2026-09-01.org');
    expect(resolveJournalBucket(instant, 'yearly').path).toBe('journal/2026/2026-01-01.org');
  });

  it('starts a weekly bucket on Monday', () => {
    // 2026-09-13 is a Sunday, so it belongs to the week starting 2026-09-07.
    const bucket = resolveJournalBucket(new Date(2026, 8, 13), 'weekly');

    expect(bucket.start.getDate()).toBe(7);
    expect(bucket.start.getDay()).toBe(1);
  });

  it('changes file when the week does, which two days a day apart may cross', () => {
    /*
     * `ADR-0253`: a week is a file, so "yesterday" is in **another** file every
     * Monday — and a test (or a caller) that reads "today's bucket" for two days
     * is wrong on that one day of seven. Fixed dates rather than the machine's
     * clock: a rule about which day it is must not depend on which day it is.
     */
    expect(resolveJournalBucket(new Date(2026, 8, 20, 9), 'weekly').path).toBe(
      'journal/2026/2026-09-14.org',
    );
    expect(resolveJournalBucket(new Date(2026, 8, 21, 9), 'weekly').path).toBe(
      'journal/2026/2026-09-21.org',
    );
    // …and the six days inside one week are one file.
    expect(resolveJournalBucket(new Date(2026, 8, 26, 9), 'weekly').path).toBe(
      resolveJournalBucket(new Date(2026, 8, 21, 9), 'weekly').path,
    );
  });

  it('takes the directory year from the first day, not from the instant', () => {
    // 2027-01-01 is a Friday, so its week starts on Monday 2026-12-28.
    const bucket = resolveJournalBucket(new Date(2027, 0, 1), 'weekly');

    expect(bucket.id).toBe('2026-12-28');
    expect(bucket.path).toBe('journal/2026/2026-12-28.org');
  });

  it('defaults to weekly granularity', () => {
    const bucket = resolveJournalBucket(new Date(2026, 8, 13), DEFAULT_JOURNAL_GRANULARITY);

    expect(bucket.granularity).toBe('weekly');
    expect(bucket.path).toBe('journal/2026/2026-09-07.org');
  });
});

describe('parseJournalBucketPath', () => {
  it('round-trips every granularity', () => {
    const instants = [
      new Date(2026, 8, 13, 19, 20),
      new Date(2026, 8, 13),
      new Date(2026, 8, 1),
      new Date(2027, 0, 1),
      new Date(2026, 0, 1),
    ] as const;

    for (const granularity of ALL_GRANULARITIES) {
      for (const instant of instants) {
        const bucket = resolveJournalBucket(instant, granularity);
        expect(parseJournalBucketPath(bucket.path, granularity)).toEqual(bucket);
      }
    }
  });

  it('rejects paths outside the journal directory', () => {
    expect(parseJournalBucketPath('inbox.org', 'daily')).toBeNull();
    expect(parseJournalBucketPath('notes/2026/2026-09-13.org', 'daily')).toBeNull();
    expect(parseJournalBucketPath('journal/2026/2026-09-13.txt', 'daily')).toBeNull();
  });

  it('rejects an impossible date instead of inventing one', () => {
    expect(parseJournalBucketPath('journal/2026/2026-02-30.org', 'daily')).toBeNull();
    expect(parseJournalBucketPath('journal/2026/2026-13-01.org', 'daily')).toBeNull();
  });

  it('still refuses a name that is not a day', () => {
    expect(parseJournalBucketPath('journal/2026/scratch.org', 'weekly')).toBeNull();
    expect(parseJournalBucketPath('journal/2026/2026-09.org', 'weekly')).toBeNull();
    expect(parseJournalBucketPath('journal/26/2026-09-16.org', 'weekly')).toBeNull();
  });

  it('reads a day-named file the current setting would not have written', () => {
    // 2026-09-13 is a Sunday, 2026-09-16 a Wednesday: neither starts a week.
    // Both are ordinary files somebody wrote — a journal from when this
    // workspace was `daily`, or one written in Emacs — and the setting decides
    // where *new* entries go, not which text can be read (`ADR-0186`).
    const sunday = parseJournalBucketPath('journal/2026/2026-09-13.org', 'weekly');

    expect(sunday?.id).toBe('2026-09-13');
    expect(sunday?.path).toBe('journal/2026/2026-09-13.org');
    // A file named for one day is appended to by the daily rule.
    expect(sunday?.granularity).toBe('daily');
    expect(parseJournalBucketPath('journal/2026/2026-09-16.org', 'weekly')?.id).toBe('2026-09-16');
    expect(parseJournalBucketPath('journal/2026/2026-09-13.org', 'monthly')?.id).toBe('2026-09-13');
  });

  it('keeps the period start on the configured granularity', () => {
    // The round trip has to stay exact, or every writer would be reading its
    // own file back differently from how it wrote it.
    for (const granularity of ALL_GRANULARITIES) {
      const bucket = resolveJournalBucket(new Date(2026, 8, 13), granularity);

      expect(parseJournalBucketPath(bucket.path, granularity)).toEqual(bucket);
    }
  });

  it('takes a file\'s own day even when its directory disagrees', () => {
    // Hand-moving a file between year folders must not make its text vanish:
    // the layout says which folder a bucket *should* be in, not which files are
    // readable (`ADR-0186`).
    const bucket = parseJournalBucketPath('journal/2025/2026-09-16.org', 'weekly');

    expect(bucket?.id).toBe('2026-09-16');
    expect(bucket?.path).toBe('journal/2025/2026-09-16.org');
  });
});

describe('ordering', () => {
  it('sorts buckets newest first and ignores unrelated files', () => {
    const buckets = toJournalBucketsDescending(
      [
        'journal/2026/2026-09-01.org',
        'journal/2026/2026-09-13.org',
        'journal/README.md',
        'journal/2026/2026-09-13.org',
      ],
      'daily',
    );

    expect(buckets.map((bucket) => bucket.id)).toEqual(['2026-09-13', '2026-09-01']);
  });

  it('lists a weekly workspace\'s leftover daily files too', () => {
    const buckets = toJournalBucketsDescending(
      ['journal/2026/2026-09-07.org', 'journal/2026/2026-09-16.org'],
      'weekly',
    );

    expect(buckets.map((bucket) => bucket.id)).toEqual(['2026-09-16', '2026-09-07']);
  });

  it('orders by id descending', () => {
    const newer = resolveJournalBucket(new Date(2026, 8, 13), 'weekly');
    const older = resolveJournalBucket(new Date(2026, 8, 1), 'weekly');

    expect(compareJournalBucketsDescending(newer, older)).toBeLessThan(0);
  });

  it('keeps ids sortable across granularities', () => {
    const ids = ALL_GRANULARITIES.map(
      (granularity: JournalGranularity) => resolveJournalBucket(new Date(2026, 8, 13), granularity).id,
    );

    expect(ids).toEqual(['2026-09-13', '2026-09-07', '2026-09-01', '2026-01-01']);
    expect([...ids].sort().reverse()).toEqual(ids);
  });
});

describe('unreadableJournalFiles', () => {
  it('names the files in the journal directory nothing can read', () => {
    const reported = unreadableJournalFiles([
      'journal/2026/2026-09-07.org',
      'journal/2026/scratch.org',
      'journal/2026/2026-09.md',
      'journal/attachments/voice.m4a',
      'journal/attachments/2026/notes.org',
      'notes/间隔重复.org',
    ]);

    expect(reported).toEqual(['journal/2026/scratch.org', 'journal/2026/2026-09.md']);
  });

  it('leaves the system\'s own files out of it', () => {
    // `.DS_Store` is not somebody's writing, and a sentence that lists it
    // teaches the reader to ignore the sentence that matters.
    expect(unreadableJournalFiles(['journal/.DS_Store', 'journal/2026/.keep'])).toEqual([]);
  });

  it('counts a day-named file as read, whatever the workspace is set to', () => {
    // The counterpart of `ADR-0186`: what the reader takes is exactly what the
    // report does not complain about, or a file could be both.
    expect(unreadableJournalFiles(['journal/2026/2026-09-16.org'])).toEqual([]);
  });
});
