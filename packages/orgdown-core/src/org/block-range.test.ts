import { describe, expect, it } from 'vitest';
import {
  blockRangeAround,
  blockRangeAt,
  blockStartLines,
  dropIndex,
  dropSlot,
} from './block-range.ts';

/** A note with a section, a paragraph, a list and a table in it. */
const NOTE = [
  '* 会议', // 0
  '开场白。', // 1
  '', // 2
  '** 议程', // 3
  '- 甲', // 4
  '  - 甲一', // 5
  '    甲一的续行', // 6
  '- 乙', // 7
  '', // 8
  '| 表头 | 值 |', // 9
  '|------+----|', // 10
  '| 一   | 1  |', // 11
  '* 收尾', // 12
  '谢谢。', // 13
].join('\n');

describe('blockRangeAt', () => {
  it('takes a headline and everything under it', () => {
    expect(blockRangeAt(NOTE, 0)).toEqual({ from: 0, to: 11 });
  });

  it('takes the section, not the document, for the last headline', () => {
    expect(blockRangeAt(NOTE, 12)).toEqual({ from: 12, to: 13 });
  });

  it('takes a nested headline when you point at the headline itself', () => {
    expect(blockRangeAt(NOTE, 3)).toEqual({ from: 3, to: 11 });
  });

  it('takes the paragraph, not the section, when you point at the prose', () => {
    // A handle on a paragraph that moved the chapter would be a trap.
    expect(blockRangeAt(NOTE, 1)).toEqual({ from: 1, to: 1 });
  });

  it('takes a list item with its children, and not its siblings', () => {
    expect(blockRangeAt(NOTE, 4)).toEqual({ from: 4, to: 6 });
    expect(blockRangeAt(NOTE, 5)).toEqual({ from: 5, to: 6 });
    expect(blockRangeAt(NOTE, 7)).toEqual({ from: 7, to: 7 });
  });

  it('takes the item when you point at an item continuation line', () => {
    expect(blockRangeAt(NOTE, 6)).toEqual({ from: 5, to: 6 });
  });

  it('takes a whole table', () => {
    // Rows are only a table together: moving one row out of it moves a pipe.
    expect(blockRangeAt(NOTE, 10)).toEqual({ from: 9, to: 11 });
  });

  it('takes a blank line as its own block', () => {
    expect(blockRangeAt(NOTE, 2)).toEqual({ from: 2, to: 2 });
  });

  it('has nothing to say about a line that is not there', () => {
    expect(blockRangeAt(NOTE, -1)).toBeNull();
    expect(blockRangeAt(NOTE, 40)).toBeNull();
  });
});

describe('a delimited block', () => {
  const blocks = ['前一段。', '#+BEGIN_SRC js', 'const a = 1;', '#+END_SRC', '后一段。'].join('\n');

  it('travels whole, from any line inside it', () => {
    for (const line of [1, 2, 3]) {
      expect(blockRangeAt(blocks, line)).toEqual({ from: 1, to: 3 });
    }
  });
});

describe('blockStartLines', () => {
  it('is in order, with no line named twice', () => {
    const starts = blockStartLines(NOTE);

    expect(starts).toEqual([...starts].sort((left, right) => left - right));
    expect(new Set(starts).size).toBe(starts.length);
  });

  it('puts every handle at the start of the block it moves', () => {
    // A handle half way down its own block would look like it moved the line
    // under the pointer and then move something else.
    for (const line of blockStartLines(NOTE)) {
      expect(blockRangeAt(NOTE, line)?.from).toBe(line);
    }
  });

  it('names the runs a gutter puts a handle on', () => {
    // The heading, the prose, the blank, the nested heading, the item with its
    // child, the second item, the blank, the table and the closing section.
    expect(blockStartLines(NOTE).map((line) => {
      const block = blockRangeAt(NOTE, line);
      return `${block?.from}-${block?.to}`;
    })).toEqual([
      '0-11',
      '1-1',
      '2-2',
      '3-11',
      '4-6',
      '7-7',
      '8-8',
      '9-11',
      '12-13',
      '13-13',
    ]);
  });
});

describe('blockRangeAround', () => {
  it('is one block when the selection is inside it', () => {
    /*
     * A selection is a text editor's multi-select (`US-OE-001.5`): three
     * paragraphs picked out are three blocks to carry. Snapping outward is what
     * makes "from the first word" and "from the third word" the same act.
     */
    expect(blockRangeAround(NOTE, 1, 1)).toEqual({ from: 1, to: 1 });
    // Both ends are inside the first item: it and its children, not its sibling.
    expect(blockRangeAround(NOTE, 4, 6)).toEqual({ from: 4, to: 6 });
  });

  it('covers every block the selection touches, and the ones between', () => {
    // From the opening paragraph to the end of the list: both, and the nested
    // bits in between, because that is what a contiguous carry means.
    expect(blockRangeAround(NOTE, 1, 7)).toEqual({ from: 1, to: 7 });
    expect(blockRangeAround(NOTE, 1, 11)).toEqual({ from: 1, to: 11 });
  });

  it('carries a whole section when the selection starts on its heading', () => {
    // A heading *is* its section (`ADR-0094`), so a selection that begins there
    // begins with the section.
    expect(blockRangeAround(NOTE, 3, 11)).toEqual({ from: 3, to: 11 });
  });

  it('settles an end that lands on a gap without carrying the gap', () => {
    // The blank line between the list and the table is nobody's block: the
    // selection settles on the prose on the other side of it.
    expect(blockRangeAround(NOTE, 8, 11)).toEqual({ from: 9, to: 11 });
  });

  it('takes the ends in either order', () => {
    expect(blockRangeAround(NOTE, 11, 1)).toEqual({ from: 1, to: 11 });
  });

  it('answers nothing for a line that does not exist', () => {
    expect(blockRangeAround(NOTE, -1, 1)).toBeNull();
    expect(blockRangeAround(NOTE, 1, 99)).toBeNull();
  });
});

describe('dropIndex', () => {
  const dragged = { from: 4, to: 6 };

  it('names the gap above or below the block under the pointer', () => {
    expect(dropIndex(dragged, { from: 9, to: 11 }, 'top')).toBe(9);
    expect(dropIndex(dragged, { from: 9, to: 11 }, 'bottom')).toBe(12);
  });

  it('is no move when the drop lands back where the block came from', () => {
    expect(dropIndex(dragged, { from: 4, to: 6 }, 'top')).toBeNull();
    expect(dropIndex(dragged, { from: 4, to: 6 }, 'bottom')).toBeNull();
    expect(dropIndex(dragged, { from: 7, to: 8 }, 'top')).toBeNull();
  });

  it('is a move when the other side of a neighbour is named', () => {
    expect(dropIndex(dragged, { from: 0, to: 1 }, 'top')).toBe(0);
    // The gap under the block above is a real place, two lines up.
    expect(dropIndex(dragged, { from: 0, to: 1 }, 'bottom')).toBe(2);
    expect(dropIndex(dragged, { from: 8, to: 9 }, 'bottom')).toBe(10);
  });
});

describe('dropSlot', () => {
  it('names the gap without asking whether a move would mean anything', () => {
    /*
     * A **copy** may be dropped exactly where the original is — that is how a
     * paragraph is duplicated — so the slot is `dropIndex` without its veto
     * (`ADR-0112`).
     */
    expect(dropSlot({ from: 4, to: 6 }, 'top')).toBe(4);
    expect(dropSlot({ from: 4, to: 6 }, 'bottom')).toBe(7);
    expect(dropIndex({ from: 4, to: 6 }, { from: 4, to: 6 }, 'top')).toBeNull();
    expect(dropSlot({ from: 4, to: 6 }, 'top')).toBe(4);
  });
});
