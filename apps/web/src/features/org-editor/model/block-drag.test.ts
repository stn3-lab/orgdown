import { describe, expect, it } from 'vitest';
import { blockStartsInLineRanges, narrowestChange } from './block-drag';

/** Applies a change the way CodeMirror would. */
const apply = (text: string, change: { from: number; to: number; insert: string }): string =>
  `${text.slice(0, change.from)}${change.insert}${text.slice(change.to)}`;

describe('narrowestChange', () => {
  it('rewrites only what actually changed', () => {
    // A block that moved two lines up: everything outside the span keeps its
    // bytes, which is what lets folding, decorations and the caret live through
    // the edit.
    const before = 'a\nb\nc\nd\n';
    const after = 'a\nc\nb\nd\n';
    const change = narrowestChange(before, after);

    expect(apply(before, change)).toBe(after);
    // `b\nc` is the span that differs; the head and the tail are kept.
    expect(change).toEqual({ from: 2, to: 5, insert: 'c\nb' });
  });

  it('is empty when nothing changed', () => {
    expect(narrowestChange('same', 'same')).toEqual({ from: 4, to: 4, insert: '' });
  });

  it('reduces to an insertion at the end', () => {
    expect(narrowestChange('a', 'ab')).toEqual({ from: 1, to: 1, insert: 'b' });
  });

  it('reduces to a deletion', () => {
    expect(narrowestChange('ab', 'a')).toEqual({ from: 1, to: 2, insert: '' });
  });

  it('keeps a shared head and tail from swallowing each other', () => {
    // "aa" → "a": the head and the tail are the same character, and the change
    // still has to remove exactly one of them.
    expect(narrowestChange('aa', 'a')).toEqual({ from: 1, to: 2, insert: '' });
    expect(apply('aa', narrowestChange('aa', 'a'))).toBe('a');
  });

  it('rebuilds any pair of texts it is given', () => {
    const pairs: readonly (readonly [string, string])[] = [
      ['', 'x'],
      ['x', ''],
      ['one\ntwo\nthree\n', 'two\none\nthree\n'],
      ['| a | b |\n', '| b | a |\n'],
      ['你好\n世界\n', '世界\n你好\n'],
    ];

    for (const [before, after] of pairs) {
      expect(apply(before, narrowestChange(before, after))).toBe(after);
    }
  });
});

describe('blockStartsInLineRanges', () => {
  const starts = [0, 5, 10, 15, 20, 25, 30];

  it('returns only the handles inside the visible lines', () => {
    expect(
      blockStartsInLineRanges(starts, [
        { from: 4, to: 16 },
        { from: 21, to: 31 },
      ]),
    ).toEqual([5, 10, 15, 25, 30]);
  });

  it('does not scan or return distant blocks', () => {
    expect(blockStartsInLineRanges(starts, [{ from: 9, to: 11 }])).toEqual([10]);
    expect(blockStartsInLineRanges(starts, [{ from: 40, to: 60 }])).toEqual([]);
  });
});
