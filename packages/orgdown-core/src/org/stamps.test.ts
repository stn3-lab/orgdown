import { describe, expect, it } from 'vitest';
import { formatStamp, readStamps, readTimedStamps, rewriteStamp } from './stamps.ts';

describe('readStamps', () => {
  it('reads a day, a moment and a range', () => {
    const stamps = readStamps(
      ['* Meeting', '  <2026-09-14 Mon 09:30-10:30>', '  [2026-09-15 Tue]'].join('\n'),
    );

    expect(stamps).toEqual([
      {
        lineIndex: 1,
        column: 2,
        day: '2026-09-14',
        startMinutes: 9 * 60 + 30,
        endMinutes: 10 * 60 + 30,
        active: true,
        raw: '<2026-09-14 Mon 09:30-10:30>',
      },
      {
        lineIndex: 2,
        column: 2,
        day: '2026-09-15',
        startMinutes: null,
        endMinutes: null,
        active: false,
        raw: '[2026-09-15 Tue]',
      },
    ]);
  });

  it('reads a single moment, which is not a range', () => {
    const [stamp] = readStamps('<2026-09-14 Mon 09:30>');

    expect(stamp?.startMinutes).toBe(570);
    expect(stamp?.endMinutes).toBeNull();
  });

  it('reads the style Emacs writes ranges with, spaced or doubled', () => {
    expect(readStamps('<2026-09-14 Mon 09:30 - 10:30>')[0]?.endMinutes).toBe(630);
    expect(readStamps('<2026-09-14 Mon 09:30--10:30>')[0]?.endMinutes).toBe(630);
  });

  it('ignores a repeater rather than reading it as a time', () => {
    // `+1w` and `-3d` sit after the times, and neither is an hour.
    const [stamp] = readStamps('<2026-09-14 Mon 09:30 +1w -3d>');

    expect(stamp?.day).toBe('2026-09-14');
    expect(stamp?.startMinutes).toBe(570);
    expect(stamp?.endMinutes).toBeNull();
  });

  it('keeps the weekday out of the day it reports', () => {
    expect(readStamps('[2026-09-14 Monday 09:30]')[0]?.day).toBe('2026-09-14');
    expect(readStamps('[2026-09-14 09:30]')[0]?.startMinutes).toBe(570);
  });

  it('reads several stamps on one line', () => {
    const stamps = readStamps('from <2026-09-14 Mon 09:30> until <2026-09-14 Mon 11:00>');

    expect(stamps.map((stamp) => stamp.startMinutes)).toEqual([570, 660]);
  });

  it('refuses a time that is not one', () => {
    expect(readStamps('[2026-09-14 Mon 25:00]')[0]?.startMinutes).toBeNull();
    expect(readStamps('[2026-09-14 Mon 09:70]')[0]?.startMinutes).toBeNull();
  });

  it('says nothing about text with no timestamp in it', () => {
    expect(readStamps('just a line of prose')).toEqual([]);
    expect(readStamps('a link [[orgdown://journal/1][other]]')).toEqual([]);
  });
});

describe('readTimedStamps', () => {
  it('keeps only the stamps a calendar can place on an hour', () => {
    const content = ['<2026-09-14 Mon 09:30-10:30>', '[2026-09-15 Tue]'].join('\n');

    expect(readTimedStamps(content)).toHaveLength(1);
    expect(readTimedStamps(content)[0]?.day).toBe('2026-09-14');
  });
});

describe('formatStamp', () => {
  it('writes the shapes Org writes', () => {
    // 2026-09-14 is a Monday.
    expect(formatStamp('2026-09-14', null)).toBe('<2026-09-14 Mon>');
    expect(formatStamp('2026-09-14', 9 * 60 + 30)).toBe('<2026-09-14 Mon 09:30>');
    expect(formatStamp('2026-09-14', 9 * 60 + 30, 10 * 60 + 30)).toBe(
      '<2026-09-14 Mon 09:30-10:30>',
    );
  });
});

describe('rewriteStamp', () => {
  it('moves a stamp to another hour, keeping the line around it', () => {
    const content = 'standup <2026-09-14 Mon 09:30-10:30> with the team';
    const next = rewriteStamp(
      content,
      { lineIndex: 0, column: 8 },
      { day: '2026-09-14', startMinutes: 11 * 60, endMinutes: 12 * 60 },
    );

    expect(next).toBe('standup <2026-09-14 Mon 11:00-12:00> with the team');
  });

  it('moves a stamp to another day, keeping its hours', () => {
    const content = '- <2026-09-14 Mon 09:30-10:30> standup';
    const next = rewriteStamp(
      content,
      { lineIndex: 0, column: 2 },
      { day: '2026-09-16', startMinutes: 9 * 60 + 30, endMinutes: 10 * 60 + 30 },
    );

    expect(next).toBe('- <2026-09-16 Wed 09:30-10:30> standup');
  });

  it('tells two stamps on one line apart by where they are', () => {
    // Which one moves is a question about position, not about what it says: the
    // stamp that changes is the one the pointer was over.
    const content = 'from <2026-09-14 Mon 09:30> until <2026-09-14 Mon 11:00>';
    const second = readStamps(content)[1];
    const next = rewriteStamp(
      content,
      { lineIndex: second?.lineIndex ?? 0, column: second?.column ?? -1 },
      { day: '2026-09-14', startMinutes: 12 * 60, endMinutes: null },
    );

    expect(next).toBe('from <2026-09-14 Mon 09:30> until <2026-09-14 Mon 12:00>');
  });

  it('resizes a stamp from a range to a single moment, and back', () => {
    const content = '<2026-09-14 Mon 09:30-10:30> standup';
    const shortened = rewriteStamp(
      content,
      { lineIndex: 0, column: 0 },
      { day: '2026-09-14', startMinutes: 9 * 60 + 30, endMinutes: null },
    );
    expect(shortened).toBe('<2026-09-14 Mon 09:30> standup');

    const lengthened = rewriteStamp(
      shortened,
      { lineIndex: 0, column: 0 },
      { day: '2026-09-14', startMinutes: 9 * 60 + 30, endMinutes: 11 * 60 },
    );
    expect(lengthened).toBe('<2026-09-14 Mon 09:30-11:00> standup');
  });

  it('changes nothing when that stamp is not there', () => {
    const content = 'nothing to move';
    expect(
      rewriteStamp(
        content,
        { lineIndex: 0, column: 4 },
        { day: '2026-09-14', startMinutes: 60, endMinutes: null },
      ),
    ).toBe(content);
    expect(
      rewriteStamp(
        content,
        { lineIndex: 9, column: 0 },
        { day: '2026-09-14', startMinutes: 60, endMinutes: null },
      ),
    ).toBe(content);
  });
});
