import { describe, expect, it } from 'vitest';
import { onThisDay, type DatedEntry } from './on-this-day';

/** An entry on a day. */
const entry = (day: string, text = day): DatedEntry => ({
  reference: `journal/${day}`,
  day,
  text,
});

describe('onThisDay', () => {
  it('finds the same date in earlier years, newest first', () => {
    const entries = [
      entry('2026-09-15', '今天'),
      entry('2024-09-15', '前年'),
      entry('2025-09-15', '去年'),
      entry('2025-09-14', '昨天'),
    ];

    // The nearest past comes first: it is the comparison people actually make.
    expect(onThisDay(entries, '2026-09-15').map((found) => found.text)).toEqual(['去年', '前年']);
  });

  it('leaves today out', () => {
    // Today is not history, and it is already on screen.
    expect(onThisDay([entry('2026-09-15')], '2026-09-15')).toEqual([]);
  });

  it('matches a leap day only to leap days', () => {
    // 2024 was a leap year; 2025 has no 29 February to compare with.
    const entries = [entry('2024-02-29'), entry('2025-03-01')];

    expect(onThisDay(entries, '2028-02-29').map((found) => found.day)).toEqual(['2024-02-29']);
    // And 1 March does not reach back to a 29 February.
    expect(onThisDay(entries, '2026-03-01').map((found) => found.day)).toEqual(['2025-03-01']);
  });

  it('says nothing when there is nothing to compare with', () => {
    expect(onThisDay([], '2026-09-15')).toEqual([]);
    expect(onThisDay([entry('2026-09-16')], '2026-09-15')).toEqual([]);
  });
});
