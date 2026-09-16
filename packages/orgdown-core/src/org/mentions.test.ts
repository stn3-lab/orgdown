import { describe, expect, it } from 'vitest';
import { findPhraseOccurrences, linkPhraseAt } from './mentions.ts';

describe('findPhraseOccurrences', () => {
  it('finds a phrase and reports where it is', () => {
    const found = findPhraseOccurrences('nothing here\n间隔重复很有效', '间隔重复');

    expect(found).toEqual([
      { lineIndex: 1, start: 0, end: 4, line: '间隔重复很有效' },
    ]);
  });

  it('ignores case, and keeps the text as it was written', () => {
    const [found] = findPhraseOccurrences('I read Reading Notes yesterday', 'reading notes');

    // The range covers the user's own capitalisation, which is what a link's
    // label has to keep.
    expect(found).toMatchObject({ start: 7, end: 20 });
    expect('I read Reading Notes yesterday'.slice(found?.start, found?.end)).toBe('Reading Notes');
  });

  it('skips a phrase that is already a link', () => {
    const text = [
      'see [[orgdown://note/reading][Reading notes]]',
      'and orgdown://note/reading bare',
      'Reading notes on its own',
    ].join('\n');

    // Only the third line is unlinked; the first two are what the user already
    // did, and reporting them would be asking for the same work twice.
    expect(findPhraseOccurrences(text, 'Reading notes').map((found) => found.lineIndex)).toEqual([2]);
  });

  it('does not match inside a longer Latin word', () => {
    const text = 'my Reading notesx file\nReading notes';

    expect(findPhraseOccurrences(text, 'Reading notes').map((found) => found.lineIndex)).toEqual([1]);
  });

  it('matches next to Chinese text, which has no word boundaries', () => {
    // Inserting a boundary requirement here would make Chinese titles unfindable.
    expect(findPhraseOccurrences('我昨天读了间隔重复这本书', '间隔重复')).toHaveLength(1);
  });

  it('finds every occurrence, including two on one line', () => {
    const found = findPhraseOccurrences('repeat repeat', 'repeat');

    expect(found.map((item) => item.start)).toEqual([0, 7]);
  });

  it('has nothing to say about an empty phrase', () => {
    expect(findPhraseOccurrences('anything', '   ')).toEqual([]);
  });

  it('searches literally, so punctuation in a title is safe', () => {
    // A note called "Q&A (draft)" is not a regular expression.
    const found = findPhraseOccurrences('the Q&A (draft) file', 'Q&A (draft)');

    expect(found).toHaveLength(1);
  });
});

describe('linkPhraseAt', () => {
  it('wraps the phrase and leaves the rest of the line alone', () => {
    const found = findPhraseOccurrences('  买了一本关于间隔重复的书  ', '间隔重复');

    expect(linkPhraseAt('  买了一本关于间隔重复的书  ', found[0]!, 'orgdown://note/srs')).toBe(
      '  买了一本关于[[orgdown://note/srs][间隔重复]]的书  ',
    );
  });

  it('keeps the user’s own words as the label', () => {
    const text = 'see Reading Notes about it';
    const found = findPhraseOccurrences(text, 'reading notes');

    expect(linkPhraseAt(text, found[0]!, 'orgdown://note/reading')).toBe(
      'see [[orgdown://note/reading][Reading Notes]] about it',
    );
  });

  it('touches only the line the occurrence is on', () => {
    const text = ['first line', 'second line', 'third line'].join('\n');

    expect(linkPhraseAt(text, { lineIndex: 1, start: 0, end: 6 }, 'orgdown://note/x')).toBe(
      ['first line', '[[orgdown://note/x][second]] line', 'third line'].join('\n'),
    );
  });

  it('refuses a range that does not fit, rather than editing something else', () => {
    const text = 'short';

    expect(linkPhraseAt(text, { lineIndex: 0, start: 2, end: 99 }, 'orgdown://note/x')).toBe(text);
    expect(linkPhraseAt(text, { lineIndex: 4, start: 0, end: 2 }, 'orgdown://note/x')).toBe(text);
    expect(linkPhraseAt(text, { lineIndex: 0, start: 3, end: 3 }, 'orgdown://note/x')).toBe(text);
  });
});
