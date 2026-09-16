import { describe, expect, it } from 'vitest';
import {
  ALIAS_CONTAINS,
  ALIAS_STARTS,
  SLUG_CONTAINS,
  SLUG_STARTS,
  TITLE_CONTAINS,
  TITLE_STARTS,
  matchOf,
  titleRank,
} from './title-match';

const note = (title: string, slug = title) => ({ title, slug });

describe('titleRank', () => {
  it('puts the beginning of a title first', () => {
    expect(titleRank(note('间隔重复'), '间隔')).toBe(TITLE_STARTS);
  });

  it('then the beginning of the slug', () => {
    // A slug is the file's own name for the note: `关于间隔重复` is the title, and
    // `间隔重复` is what the file is called.
    expect(titleRank(note('关于间隔重复', '间隔重复'), '间隔')).toBe(SLUG_STARTS);
  });

  it('then a match anywhere in the title', () => {
    expect(titleRank(note('关于间隔重复', 'about-spacing'), '间隔')).toBe(TITLE_CONTAINS);
  });

  it('and last, a match anywhere in the slug', () => {
    // The title has to miss the query entirely for the slug to be the answer.
    expect(titleRank(note('Spacing', '关于间隔重复的方法'), '间隔')).toBe(SLUG_CONTAINS);
  });

  it('is case-insensitive, and null when nothing matches', () => {
    expect(titleRank(note('Reading Notes'), 'reading')).toBe(TITLE_STARTS);
    expect(titleRank(note('Reading Notes'), '游泳')).toBeNull();
  });

  it('does not match characters that are merely present in order', () => {
    /*
     * Fuzzy subsequence matching sounds generous and reads as noise: for a
     * title written in Chinese, offering every note whose characters happen to
     * appear in order is a list nobody finishes.
     */
    expect(titleRank(note('间隔重复'), '间复')).toBeNull();
  });

  it('finds a name an input method left a space inside', () => {
    /*
     * `ADR-0171`'s rule, applied where a name is what is being searched for
     * (`ADR-0179`): typing 「间隔 重复」 on a phone is what the input method
     * produces, and «nothing found» was the answer on a surface whose whole job
     * is finding a note by name.
     */
    expect(titleRank(note('间隔重复'), '间隔 重复')).toBe(TITLE_STARTS);
    expect(titleRank(note('Reading Notes'), 'reading notes')).toBe(TITLE_STARTS);
  });

  it('treats a full-width character as the character it is', () => {
    // `复盘：上周` is written with a full-width colon and typed with a half-width
    // one (or the reverse) — the same character, to the person typing it.
    expect(titleRank(note('复盘：上周'), '复盘:')).toBe(TITLE_STARTS);
    expect(titleRank(note('复盘: 上周'), '复盘：')).toBe(TITLE_STARTS);
  });

  it('finds a note by one of its other names, and says which name it was', () => {
    /*
     * `ADR-0196`/`ADR-0197`: a note may be called several things, and the two
     * surfaces that find a note by name have to offer it for any of them. The
     * match carries **which** name answered, so a row can say why it is there.
     */
    const withAlias = { title: '间隔重复', slug: '间隔重复', aliases: ['SR', 'spaced repetition'] };

    expect(matchOf(withAlias, 'sr')).toEqual({ rank: ALIAS_STARTS, via: 'alias', name: 'SR' });
    expect(matchOf(withAlias, 'repetition')).toEqual({
      rank: ALIAS_CONTAINS,
      via: 'alias',
      name: 'spaced repetition',
    });
    // The title still wins when the query is the title: an alias is not a
    // stronger claim about what the note is called.
    expect(matchOf(withAlias, '间隔')).toEqual({
      rank: TITLE_STARTS,
      via: 'title',
      name: '间隔重复',
    });
  });

  it('puts an alias in front of a slug that happens to start the same way', () => {
    /*
     * A slug is the file name this application derives; an alias is a word
     * somebody chose. When `SR` is what was typed, the note they taught that
     * abbreviation to comes before a file that merely begins with those letters.
     */
    const targets = [
      // A file whose name begins with those letters, but whose title does not.
      { title: '会议记录', slug: 'sr-meeting' },
      { title: '间隔重复', slug: '间隔重复', aliases: ['SR'] },
    ];

    expect([...targets].sort((left, right) => titleRank(left, 'SR')! - titleRank(right, 'SR')!)).toEqual([
      targets[1],
      targets[0],
    ]);
  });
});
