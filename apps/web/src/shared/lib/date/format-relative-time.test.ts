import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from './format-relative-time';

/* Built in local time, because the formatter speaks local time. */
const NOW = new Date(2026, 9, 28, 15, 0);
const at = (month: number, day: number, hour = 12, minute = 0, year = 2026): number =>
  new Date(year, month, day, hour, minute).getTime();

describe('formatRelativeTime', () => {
  it('says 刚刚 for something that has not aged a minute', () => {
    expect(formatRelativeTime(NOW.getTime() - 20_000, NOW)).toBe('刚刚');
  });

  it('counts minutes within the hour', () => {
    expect(formatRelativeTime(NOW.getTime() - 12 * 60_000, NOW)).toBe('12 分钟前');
  });

  it('names today by its clock', () => {
    expect(formatRelativeTime(at(9, 28, 9, 5), NOW)).toBe('今天 09:05');
  });

  it('says 昨天 for the day before', () => {
    expect(formatRelativeTime(at(9, 27, 23, 0), NOW)).toBe('昨天');
  });

  it('uses a month and a day inside the same year', () => {
    expect(formatRelativeTime(at(8, 7, 10, 0), NOW)).toBe('9月7日');
  });

  it('keeps the year for another year', () => {
    expect(formatRelativeTime(at(0, 2, 3, 4, 2024), NOW)).toBe('2024年1月2日');
  });

  it('returns nothing when the carrier gave a time that is not one', () => {
    expect(formatRelativeTime(Number.NaN, NOW)).toBe('');
  });
});
