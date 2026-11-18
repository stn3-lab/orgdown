import { describe, expect, it } from 'vitest';
import {
  formatCapturedAt,
  formatCardDay,
  formatEntryStamp,
  formatJournalDay,
  formatJournalDayLabel,
  formatJournalFocusStamp,
} from './format-captured-at';

/*
 * Dates are built in local time so the assertions do not depend on the machine
 * timezone; the formatter intentionally renders local time.
 */
const NOW = new Date(2026, 8, 13, 20, 0);

describe('formatCapturedAt', () => {
  it('labels a capture from today', () => {
    expect(formatCapturedAt(new Date(2026, 8, 13, 19, 20).toISOString(), NOW)).toBe('今天 19:20');
  });

  it('labels a capture from yesterday', () => {
    expect(formatCapturedAt(new Date(2026, 8, 12, 9, 5).toISOString(), NOW)).toBe('昨天 09:05');
  });

  it('falls back to an absolute date for older captures', () => {
    expect(formatCapturedAt(new Date(2024, 0, 2, 3, 4).toISOString(), NOW)).toBe(
      '2024-01-02 03:04',
    );
  });

  it('returns the raw value when the timestamp cannot be parsed', () => {
    expect(formatCapturedAt('not-a-date', NOW)).toBe('not-a-date');
  });
});

describe('formatJournalDay', () => {
  it('writes a journal day the way a heading is read', () => {
    // 2026-09-07 is a Monday.
    expect(formatJournalDay('2026-09-07')).toBe('2026年9月7日 周一');
    expect(formatJournalDay('2026-09-13')).toBe('2026年9月13日 周日');
  });

  it('returns the input unchanged when it is not a day', () => {
    expect(formatJournalDay('not-a-day')).toBe('not-a-day');
  });
});

describe('formatCardDay', () => {
  it('writes a day the way a card says it, without the year', () => {
    // §9: `2026年9月7日 周一` is a heading; a card says `9月7日`.
    expect(formatCardDay('2026-09-07')).toBe('9月7日');
    expect(formatCardDay('2026-12-31')).toBe('12月31日');
  });

  it('returns the input unchanged when it is not a day', () => {
    expect(formatCardDay('2026-9-7')).toBe('2026-9-7');
  });
});

describe('formatJournalDayLabel', () => {
  it('uses the same relative and spoken day vocabulary as the toolbar', () => {
    expect(formatJournalDayLabel('2026-09-07', '2026-09-07')).toBe('今天');
    expect(formatJournalDayLabel('2026-09-07', '2026-11-14')).toBe(
      '9月7日 周一',
    );
  });

  it('keeps the year when the day is not in the current year', () => {
    expect(formatJournalDayLabel('2025-09-07', '2026-11-14')).toBe(
      '2025年9月7日 周日',
    );
  });

  it('leaves an unparseable day as written', () => {
    expect(formatJournalDayLabel('2026-9-7', '2026-11-14')).toBe('2026-9-7');
  });
});

describe('formatEntryStamp', () => {
  it('writes the whole moment a reader would say out loud', () => {
    expect(formatEntryStamp(new Date(2026, 8, 7, 19, 59).toISOString())).toBe(
      '2026年9月7日 周一 19:59',
    );
  });

  it('keeps the year and the weekday, and pads the clock', () => {
    /*
     * A card is read on its own: the group heading above it scrolls away, so the
     * stamp carries the year and the weekday the way Apple's Journal does on
     * every one of its cards (`ADR-0122`).
     */
    expect(formatEntryStamp(new Date(2026, 0, 5, 9, 5).toISOString())).toBe(
      '2026年1月5日 周一 09:05',
    );
  });

  it('answers an empty string for an unusable timestamp', () => {
    expect(formatEntryStamp('not a timestamp')).toBe('');
  });
});

describe('formatJournalFocusStamp', () => {
  it('uses the relative word for today and a short spoken date elsewhere', () => {
    expect(
      formatJournalFocusStamp(
        new Date(2026, 8, 7, 9, 12).toISOString(),
        '2026-09-07',
      ),
    ).toBe('今天 09:12');
    expect(
      formatJournalFocusStamp(
        new Date(2026, 9, 24, 21, 0).toISOString(),
        '2026-11-11',
      ),
    ).toBe('10月24日 周六 21:00');
  });

  it('keeps the year when the focused record is from another one', () => {
    expect(
      formatJournalFocusStamp(
        new Date(2025, 9, 24, 21, 0).toISOString(),
        '2026-11-11',
      ),
    ).toBe('2025年10月24日 周五 21:00');
  });
});
