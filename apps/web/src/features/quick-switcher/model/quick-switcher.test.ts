import { describe, expect, it } from 'vitest';
import { QUICK_SWITCHER_LIMIT, rankQuickTargets, type QuickTarget } from './quick-switcher';

const target = (title: string, modified: number | null = null, slug = title): QuickTarget => ({
  title,
  slug,
  modified,
});

describe('rankQuickTargets', () => {
  it('offers the note written most recently first when nothing is typed', () => {
    const notes = [
      target('旧的', 1_000),
      target('刚写的', 3_000),
      target('没有时间'),
      target('中间的', 2_000),
    ];

    /*
     * Opening the switcher and pressing Enter should go to the note you were
     * just working on; a note the carrier cannot date goes last rather than
     * first (`ADR-0020`).
     */
    expect(rankQuickTargets(notes, '').map((note) => note.target.title)).toEqual([
      '刚写的',
      '中间的',
      '旧的',
      '没有时间',
    ]);
  });

  it('finds a note by what was typed, best match first', () => {
    const notes = [target('关于间隔重复'), target('间隔重复'), target('游泳')];

    expect(rankQuickTargets(notes, '间隔').map((note) => note.target.title)).toEqual([
      '间隔重复',
      '关于间隔重复',
    ]);
  });

  it('finds a note when the keyboard put a space in the name', () => {
    /*
     * `ADR-0179`: the switcher is the surface people jump to a note with, and an
     * input method writing 「间隔 重复」 used to find nothing at all.
     */
    const notes = [target('关于间隔重复'), target('间隔重复'), target('游泳')];

    expect(rankQuickTargets(notes, '间隔 重复').map((note) => note.target.title)).toEqual([
      '间隔重复',
      '关于间隔重复',
    ]);
    // The same, when it is the *name* that carries the space.
    expect(
      rankQuickTargets([target('间隔 重复的方法')], '间隔重复').map((row) => row.target.title),
    ).toEqual(['间隔 重复的方法']);
  });

  it('offers a note whose other name is what was typed, and says which name', () => {
    // `ADR-0196`/`ADR-0197`: the switcher finds a note by any of its names — and
    // the row has to be able to explain itself, since the title does not contain
    // what was typed.
    const rows = rankQuickTargets(
      [{ slug: '间隔重复', title: '间隔重复', aliases: ['SR'], modified: null }],
      'SR',
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.match).toEqual({ rank: 1, via: 'alias', name: 'SR' });
  });

  it('breaks a tie by recency, then by name', () => {
    const notes = [
      target('读书笔记', 1_000),
      target('读书方法', 5_000),
      target('读书记录', null),
    ];

    expect(rankQuickTargets(notes, '读书').map((note) => note.target.title)).toEqual([
      '读书方法',
      '读书笔记',
      '读书记录',
    ]);
  });

  it('offers nothing when nothing matches', () => {
    expect(rankQuickTargets([target('间隔重复')], '游泳')).toEqual([]);
  });

  it('puts the pinned notes first when nothing is typed', () => {
    const notes = [
      { ...target('刚写的', 3_000) },
      { ...target('天天用的', 1_000), pinned: true },
      { ...target('偶尔看的', 2_000) },
    ];

    /*
     * A favourite is a note somebody said they work on, which is exactly the
     * answer to "which of these did I mean" (`US-OE-005.8`).
     */
    expect(rankQuickTargets(notes, '').map((note) => note.target.title)).toEqual([
      '天天用的',
      '刚写的',
      '偶尔看的',
    ]);
  });

  it('offers what was just closed after the favourites, and before the rest', () => {
    /*
     * `AC-OE-005.5`: after shutting a note the first thing a reader wants is it
     * back. A pin is still a stronger statement than a closed tab — it is a note
     * somebody said they work on — so the two orders stack rather than compete.
     */
    const notes = [
      { ...target('刚写的', 3_000) },
      { ...target('刚关掉的', 100), recentlyClosed: true },
      { ...target('天天用的', 1_000), pinned: true },
    ];

    expect(rankQuickTargets(notes, '').map((note) => note.target.title)).toEqual([
      '天天用的',
      '刚关掉的',
      '刚写的',
    ]);
  });

  it('lets a closed note break a tie, but never outrank a better match', () => {
    const notes = [
      { ...target('关于间隔重复') },
      { ...target('间隔重复'), recentlyClosed: true },
    ];

    expect(rankQuickTargets(notes, '间隔').map((note) => note.target.title)).toEqual([
      '间隔重复',
      '关于间隔重复',
    ]);
  });

  it('lets a pin break a tie, but never outrank a better match', () => {
    /*
     * A query is a question about names: a favourite that barely matches must
     * not beat a note whose name is the thing that was typed (`AC-OE-005.5`).
     */
    const notes = [
      { ...target('关于间隔重复'), pinned: true },
      { ...target('间隔重复') },
    ];

    expect(rankQuickTargets(notes, '间隔').map((note) => note.target.title)).toEqual([
      '间隔重复',
      '关于间隔重复',
    ]);

    const tied = [
      { ...target('读书笔记', 1_000) },
      { ...target('读书方法', 500), pinned: true },
    ];
    expect(rankQuickTargets(tied, '读书').map((note) => note.target.title)).toEqual([
      '读书方法',
      '读书笔记',
    ]);
  });

  it('keeps the list short enough to read', () => {
    const notes = Array.from({ length: QUICK_SWITCHER_LIMIT + 5 }, (_, index) =>
      target(`文稿 ${index}`),
    );

    expect(rankQuickTargets(notes, '文稿')).toHaveLength(QUICK_SWITCHER_LIMIT);
    expect(rankQuickTargets(notes, '')).toHaveLength(QUICK_SWITCHER_LIMIT);
  });
});
