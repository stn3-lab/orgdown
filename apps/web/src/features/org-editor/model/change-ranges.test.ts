import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { changeTouchesRanges, mapSourceRange } from './change-ranges';

const transactionOver = (doc: string, from: number, to: number, insert: string) => {
  const state = EditorState.create({ doc });
  return state.update({ changes: { from, to, insert } });
};

describe('source-range invalidation', () => {
  it('maps a range when an edit lands entirely before it', () => {
    const transaction = transactionOver('alpha\nbravo\ncharlie', 0, 0, 'new\n');
    const range = { from: 6, to: 11 };

    expect(changeTouchesRanges(transaction, [range])).toBe(false);
    expect(mapSourceRange(range, transaction)).toEqual({ from: 10, to: 15 });
  });

  it('maps a range when an edit lands entirely after it', () => {
    const transaction = transactionOver('alpha\nbravo\ncharlie', 12, 12, '!');
    const range = { from: 0, to: 5 };

    expect(changeTouchesRanges(transaction, [range])).toBe(false);
    expect(mapSourceRange(range, transaction)).toEqual(range);
  });

  it('treats every range edge as touched by an insertion', () => {
    const leftEdge = transactionOver('alpha\nbravo', 0, 0, 'x');
    const rightEdge = transactionOver('alpha\nbravo', 5, 5, 'x');

    expect(changeTouchesRanges(leftEdge, [{ from: 0, to: 5 }])).toBe(true);
    expect(changeTouchesRanges(rightEdge, [{ from: 0, to: 5 }])).toBe(true);
  });

  it('detects deletion and replacement inside a range', () => {
    const deletion = transactionOver('alpha\nbravo', 2, 4, '');
    const replacement = transactionOver('alpha\nbravo', 1, 3, 'ZZ');

    expect(changeTouchesRanges(deletion, [{ from: 0, to: 5 }])).toBe(true);
    expect(changeTouchesRanges(replacement, [{ from: 0, to: 5 }])).toBe(true);
  });

  it('detects one touched range among several changes and candidates', () => {
    const state = EditorState.create({ doc: 'alpha\nbravo\ncharlie\ndelta' });
    const transaction = state.update({
      changes: [
        { from: 0, to: 1, insert: 'A' },
        { from: 12, to: 13, insert: 'B' },
      ],
    });

    expect(
      changeTouchesRanges(transaction, [
        { from: 6, to: 11 },
        { from: 12, to: 19 },
      ]),
    ).toBe(true);
  });
});
