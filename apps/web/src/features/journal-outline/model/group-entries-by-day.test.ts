import { describe, expect, it } from 'vitest';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import { groupEntries, summariseDay } from './group-entries-by-day';

/**
 * Builds an entry fixture.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param time - Local `HH:mm`.
 * @param id - Entry identifier.
 * @returns The reference.
 */
const refOf = (day: string, time: string, id: string): JournalEntryRef => {
  const [year, month, date] = day.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const at = new Date(year, month - 1, date, hour, minute).toISOString();
  return {
    bucket: resolveJournalBucket(new Date(year, month - 1, date), 'weekly'),
    entry: {
      id,
      content: `entry ${id}`,
      createdAt: at,
      updatedAt: at,
      sourceUrl: null,
      capturedFrom: null,
      capturedApp: null,
      capturedWindow: null,
      proposedBy: null,
      calendarUid: null,
      properties: new Map(),
      planning: null,
      day,
    },
  };
};

describe('groupEntries', () => {
  it('keeps entries under their own day', () => {
    const groups = groupEntries([
      refOf('2026-09-08', '09:00', 'b1'),
      refOf('2026-09-07', '21:40', 'a1'),
      refOf('2026-09-07', '09:15', 'a2'),
    ]);

    expect(groups.map((group) => group.key)).toEqual(['2026-09-08', '2026-09-07']);
    expect(groups[1].entries.map((ref) => ref.entry.id)).toEqual(['a1', 'a2']);
  });

  it('preserves the order it was given rather than re-sorting', () => {
    // `a2` is earlier than `a1`, but the caller asked for this order (for
    // example after a manual move) and must get it back.
    const groups = groupEntries([refOf('2026-09-07', '09:15', 'a2'), refOf('2026-09-07', '21:40', 'a1')]);

    expect(groups[0].entries.map((ref) => ref.entry.id)).toEqual(['a2', 'a1']);
  });

  it('falls back to the bucket id when an entry has no day', () => {
    const orphan = refOf('2026-09-07', '09:15', 'x');
    const groups = groupEntries([
      { ...orphan, entry: { ...orphan.entry, day: '' } },
    ]);

    expect(groups[0].key).toBe(orphan.bucket.id);
  });

  it('gathers a month when the reader asks for months', () => {
    const groups = groupEntries(
      [
        refOf('2026-09-08', '09:00', 'b1'),
        refOf('2026-09-07', '21:40', 'a1'),
        refOf('2026-08-31', '09:15', 'j1'),
      ],
      'month',
    );

    expect(groups.map((group) => group.key)).toEqual(['2026-09', '2026-08']);
    expect(groups[0].entries).toHaveLength(2);
  });

  it('returns nothing for an empty stream', () => {
    expect(groupEntries([])).toEqual([]);
  });
});

describe('summariseDay', () => {
  it('reports the count and the span of the day', () => {
    const [group] = groupEntries([
      refOf('2026-09-07', '21:40', 'a1'),
      refOf('2026-09-07', '09:15', 'a2'),
    ]);

    expect(summariseDay(group)).toBe('2 条 · 09:15–21:40');
  });

  it('reads the span from the clock, whichever end the stream starts at', () => {
    // `ADR-0269`: a day shown oldest-first says the same span as the reverse.
    const [group] = groupEntries([
      refOf('2026-09-07', '09:15', 'a2'),
      refOf('2026-09-07', '21:40', 'a1'),
    ]);

    expect(summariseDay(group)).toBe('2 条 · 09:15–21:40');
  });

  it('collapses a single time instead of repeating it', () => {
    const [group] = groupEntries([refOf('2026-09-07', '09:15', 'a1')]);

    expect(summariseDay(group)).toBe('1 条 · 09:15');
  });

  it('still says something when no time can be read', () => {
    const [group] = groupEntries([
      { ...refOf('2026-09-07', '09:15', 'a1'), entry: { ...refOf('2026-09-07', '09:15', 'a1').entry, createdAt: 'not-a-date' } },
    ]);

    expect(summariseDay(group)).toBe('1 条');
  });
});
