import { describe, expect, it } from 'vitest';
import { buildInsights, currentStreak, type DayActivity } from './insights';

/** A day with entries. */
const day = (day: string, entries = 1, characters = 10): DayActivity => ({
  day,
  entries,
  characters,
});

describe('currentStreak', () => {
  it('counts the days in a row that end today', () => {
    expect(
      currentStreak([day('2026-09-12'), day('2026-09-13'), day('2026-09-14')], '2026-09-14'),
    ).toBe(3);
  });

  it('does not call today a broken streak before it has been written', () => {
    /*
     * At nine in the morning nobody has written today. Ending the streak there
     * would be both wrong and discouraging, so a quiet today is skipped.
     */
    expect(currentStreak([day('2026-09-12'), day('2026-09-13')], '2026-09-14')).toBe(2);
  });

  it('stops at the first day that has none', () => {
    expect(
      currentStreak([day('2026-09-10'), day('2026-09-12'), day('2026-09-13')], '2026-09-13'),
    ).toBe(2);
  });

  it('is zero when neither today nor yesterday was written', () => {
    expect(currentStreak([day('2026-09-01')], '2026-09-14')).toBe(0);
    expect(currentStreak([], '2026-09-14')).toBe(0);
  });

  it('crosses a month boundary', () => {
    expect(currentStreak([day('2026-08-31'), day('2026-09-01')], '2026-09-01')).toBe(2);
  });
});

describe('buildInsights', () => {
  // A Monday, so the week the grid ends on is easy to reason about.
  const TODAY = '2026-09-14';

  const built = buildInsights({
    days: [day('2026-09-14', 2, 20), day('2026-09-13', 1, 5), day('2026-06-01', 5, 100)],
    tags: [
      { name: 'work', count: 3 },
      { name: 'home', count: 9 },
    ],
    today: TODAY,
    weeks: 3,
  });

  it('adds up what the workspace holds', () => {
    expect(built.totals).toEqual({ entries: 8, days: 3, characters: 125 });
    expect(built.streak).toBe(2);
    expect(built.busiest).toEqual(day('2026-06-01', 5, 100));
  });

  it('draws whole weeks, Monday first, ending with the current one', () => {
    expect(built.weeks).toHaveLength(3);
    expect(built.weeks.every((week) => week.length === 7)).toBe(true);

    // The last column is the week of 2026-09-14, which is a Monday.
    const current = built.weeks.at(-1) ?? [];
    expect(current[0]?.day).toBe('2026-09-14');

    // The oldest column starts two weeks before that.
    expect(built.weeks[0]?.[0]?.day).toBe('2026-08-31');
  });

  it('shades a day by how much was written, and leaves the future blank', () => {
    const current = built.weeks.at(-1) ?? [];

    expect(current[0]).toEqual({ day: '2026-09-14', entries: 2, level: 2 });
    // Tuesday onwards has not happened yet: empty squares, not missing ones.
    expect(current.slice(1).every((cell) => cell.day === null && cell.level === 0)).toBe(true);
  });

  it('names a column only when its month is new', () => {
    // 08-31 starts August, 09-07 starts September, 09-14 is the same month
    // again — a label per month, not a label per column.
    expect(built.monthLabels).toEqual(['8月', '9月', null]);
  });

  it('ranks the tags, keeping the ones worth showing', () => {
    expect(built.topTags).toEqual([
      { name: 'home', count: 9 },
      { name: 'work', count: 3 },
    ]);
  });

  it('carries the vocabulary as a tree beside the ranking', () => {
    const withNamespace = buildInsights({
      days: [day('2026-09-14')],
      tags: [
        { name: '读书/技术', count: 3 },
        { name: '读书/方法', count: 2 },
        { name: 'home', count: 9 },
      ],
      today: '2026-09-14',
      weeks: 1,
    });

    /*
     * The ranking is still flat — "what do I use most" — and the tree answers
     * the other question, "how did I group it" (`F-OE-010`).
     */
    expect(withNamespace.topTags[0]).toEqual({ name: 'home', count: 9 });
    expect(withNamespace.tagTree.map((node) => node.name)).toEqual(['home', '读书']);
    expect(withNamespace.tagTree[1]?.children.map((node) => node.total)).toEqual([3, 2]);
  });

  it('says nothing about a workspace with no entries', () => {
    const empty = buildInsights({ days: [], tags: [], today: TODAY, weeks: 1 });

    expect(empty.totals).toEqual({ entries: 0, days: 0, characters: 0 });
    expect(empty.streak).toBe(0);
    expect(empty.busiest).toBeNull();
    expect(empty.topTags).toEqual([]);
  });
});
