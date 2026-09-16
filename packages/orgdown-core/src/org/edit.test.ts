import { describe, expect, it } from 'vitest';
import {
  appendBlock,
  continueList,
  copyRange,
  cutRange,
  indentLines,
  insertBlockAt,
  isCheckboxLine,
  listItemOf,
  moveLines,
  moveRange,
  outdentLines,
  setCheckboxStateOnLine,
  toggleCheckboxOnLine,
} from './edit.ts';

describe('listItemOf', () => {
  it('reads the marker, the depth and the checkbox', () => {
    expect(listItemOf('  - [ ] 买牛奶')).toEqual({
      indent: '  ',
      marker: '-',
      ordered: false,
      checkbox: 'empty',
      textStart: 8,
    });
    expect(listItemOf('1) 第一件')).toMatchObject({ marker: '1)', ordered: true, checkbox: null });
    expect(listItemOf('- [X] 做完了')).toMatchObject({ checkbox: 'done' });
    expect(listItemOf('- [-] 在做')).toMatchObject({ checkbox: 'partial' });
  });

  it('leaves prose, headlines and a bare dash alone', () => {
    // `*` is a headline even where Org would take it as a bullet (`ADR-0010`),
    // and a dash that is not followed by space is a dash.
    expect(listItemOf('* [ ] 一个标题')).toBeNull();
    expect(listItemOf('购买清单：')).toBeNull();
    expect(listItemOf('-不是列表')).toBeNull();
    expect(listItemOf('---')).toBeNull();
  });
});

describe('isCheckboxLine', () => {
  it('recognises bullet and numbered list items', () => {
    expect(isCheckboxLine('- [ ] task')).toBe(true);
    expect(isCheckboxLine('  + [X] task')).toBe(true);
    expect(isCheckboxLine('1) [-] task')).toBe(true);
  });

  it('rejects prose and plain list items', () => {
    expect(isCheckboxLine('[] not a checkbox')).toBe(false);
    expect(isCheckboxLine('- no checkbox')).toBe(false);
    expect(isCheckboxLine('[ ] missing bullet')).toBe(false);
  });

  it('does not read a headline as a task, however it starts', () => {
    /*
     * `*` is a headline marker in Org, and OrgDown follows orgdown-vscode in not
     * treating it as a bullet either (ADR-0010). The cases below are that
     * project's own "not a list" fixtures.
     */
    expect(isCheckboxLine('* [ ] not a task')).toBe(false);
    expect(isCheckboxLine('-not a list')).toBe(false);
    expect(isCheckboxLine('－ not a list')).toBe(false);
    expect(toggleCheckboxOnLine('* [ ] not a task', 0)).toBe('* [ ] not a task');
  });
});

describe('toggleCheckboxOnLine', () => {
  it('checks an empty box and unchecks a checked one', () => {
    expect(toggleCheckboxOnLine('- [ ] buy milk', 0)).toBe('- [X] buy milk');
    expect(toggleCheckboxOnLine('- [X] buy milk', 0)).toBe('- [ ] buy milk');
  });

  it('treats a partial box as unchecked-then-checked', () => {
    expect(toggleCheckboxOnLine('- [-] in progress', 0)).toBe('- [X] in progress');
  });

  it('only touches the requested line', () => {
    const content = '- [ ] first\n- [ ] second';

    expect(toggleCheckboxOnLine(content, 1)).toBe('- [ ] first\n- [X] second');
  });

  it('preserves indentation, bullet style and trailing text', () => {
    expect(toggleCheckboxOnLine('   1) [ ] 缩进的任务', 0)).toBe('   1) [X] 缩进的任务');
  });

  it('leaves content unchanged when there is nothing to toggle', () => {
    expect(toggleCheckboxOnLine('plain text', 0)).toBe('plain text');
    expect(toggleCheckboxOnLine('- [ ] only', 7)).toBe('- [ ] only');
  });
});

describe('setCheckboxStateOnLine', () => {
  it('writes each state as one character', () => {
    expect(setCheckboxStateOnLine('- [ ] buy milk', 0, 'partial')).toBe('- [-] buy milk');
    expect(setCheckboxStateOnLine('- [-] buy milk', 0, 'done')).toBe('- [X] buy milk');
    expect(setCheckboxStateOnLine('- [X] buy milk', 0, 'empty')).toBe('- [ ] buy milk');
  });

  it('preserves indentation, bullet style and trailing text', () => {
    expect(setCheckboxStateOnLine('   1) [ ] 缩进的任务', 0, 'partial')).toBe('   1) [-] 缩进的任务');
  });

  it('returns the content as it was when nothing would change', () => {
    // Identity matters: the caller writes only when the text actually differs.
    const content = '- [-] in progress';

    expect(setCheckboxStateOnLine(content, 0, 'partial')).toBe(content);
    expect(setCheckboxStateOnLine('plain text', 0, 'done')).toBe('plain text');
    expect(setCheckboxStateOnLine(content, 9, 'done')).toBe(content);
  });
});

describe('indentLines', () => {
  it('indents a single line', () => {
    expect(indentLines('- a\n- b', 0, 0)).toBe('  - a\n- b');
  });

  it('indents a range as a block', () => {
    expect(indentLines('- a\n  - a1\n- b', 0, 1)).toBe('  - a\n    - a1\n- b');
  });

  it('leaves blank lines blank instead of adding whitespace', () => {
    expect(indentLines('- a\n\n- b', 0, 2)).toBe('  - a\n\n  - b');
  });
});

describe('outdentLines', () => {
  it('removes one level of indentation', () => {
    expect(outdentLines('  - a\n    - a1', 0, 1)).toBe('- a\n  - a1');
  });

  it('reaches column zero for partially indented lines', () => {
    expect(outdentLines(' - a', 0, 0)).toBe('- a');
  });

  it('treats a tab as one level', () => {
    expect(outdentLines('\t- a', 0, 0)).toBe('- a');
  });

  it('leaves unindented and out-of-range lines alone', () => {
    expect(outdentLines('- a\n- b', 0, 0)).toBe('- a\n- b');
    expect(outdentLines('  - a', 5, 6)).toBe('  - a');
  });
});

describe('moveLines', () => {
  const content = 'one\ntwo\nthree';

  it('moves a line up', () => {
    expect(moveLines(content, 1, 1, 'up')).toBe('two\none\nthree');
  });

  it('moves a line down', () => {
    expect(moveLines(content, 1, 1, 'down')).toBe('one\nthree\ntwo');
  });

  it('moves a multi-line block as a unit', () => {
    expect(moveLines('a\nb\nc\nd', 1, 2, 'down')).toBe('a\nd\nb\nc');
    expect(moveLines('a\nb\nc\nd', 1, 2, 'up')).toBe('b\nc\na\nd');
  });

  it('refuses to move past either end', () => {
    expect(moveLines(content, 0, 0, 'up')).toBe(content);
    expect(moveLines(content, 2, 2, 'down')).toBe(content);
  });

  it('ignores an invalid range', () => {
    expect(moveLines(content, 2, 1, 'up')).toBe(content);
    expect(moveLines(content, 0, 9, 'down')).toBe(content);
  });
});

describe('moveRange', () => {
  /*
   * Paragraphs, because that is what a move is handed: the editor never passes
   * an arbitrary slice of a paragraph, and the blank lines between these are
   * what a note with several blocks in it looks like (`ADR-0114`).
   */
  const content = 'a\n\nb\n\nc\n\nd\n\ne';

  it('puts a range where it was dropped, in one edit', () => {
    // "d" dropped in the gap just after "b": the slot a pointer names.
    expect(moveRange(content, { from: 6, to: 6 }, 3)).toEqual({
      text: 'a\n\nb\n\nd\n\nc\n\ne',
      from: 4,
      to: 4,
    });
  });

  it('moves a multi-line range down', () => {
    expect(moveRange(content, { from: 0, to: 2 }, 6).text).toBe('c\n\na\n\nb\n\nd\n\ne');
  });

  it('knows where the range landed, so the caret can follow it', () => {
    expect(moveRange(content, { from: 0, to: 2 }, 6)).toMatchObject({ from: 2, to: 4 });
  });

  it('appends instead of overflowing when the target is the end of the document', () => {
    expect(moveRange(content, { from: 0, to: 0 }, 9).text).toBe('b\n\nc\n\nd\n\ne\n\na');
  });

  it('does not treat the empty line a final newline casts as a place', () => {
    // A file ending in a newline ends with an empty line; dropping at the end
    // means after the last line that has something on it.
    expect(moveRange('a\nb\nc\n', { from: 0, to: 0 }, 4).text).toBe('b\nc\n\na\n');
  });

  it('is no move when the drop lands back where the range came from', () => {
    for (const target of [0, 1]) {
      expect(moveRange(content, { from: 0, to: 0 }, target)).toEqual({
        text: content,
        from: 0,
        to: 0,
      });
    }
  });

  it('ignores a target or a range that does not exist', () => {
    expect(moveRange(content, { from: 0, to: 0 }, -1).text).toBe(content);
    expect(moveRange(content, { from: 0, to: 0 }, 99).text).toBe(content);
    expect(moveRange(content, { from: 3, to: 1 }, 0).text).toBe(content);
    expect(moveRange(content, { from: 0, to: 99 }, 2).text).toBe(content);
  });

  it('does not leave a leading blank line behind when the run came from the top', () => {
    // Moving the first paragraph to the foot used to leave the file starting
    // with an empty line, which is a file somebody has to tidy (`ADR-0114`).
    expect(moveRange('a\n\nb\n', { from: 0, to: 0 }, 3).text).toBe('b\n\na\n');
  });

  it('collapses the seam to one blank line, not two', () => {
    expect(moveRange('a\n\nb\n\nc\n', { from: 2, to: 2 }, 5).text).toBe('a\n\nc\n\nb\n');
  });

  it('does not leave a trailing blank line behind when the run came from the foot', () => {
    expect(moveRange('a\n\nb', { from: 0, to: 0 }, 3).text).toBe('b\n\na');
  });

  it('keeps the file’s own ending, which a final newline casts', () => {
    // The empty last line is the file's shape, not a blank line between blocks.
    expect(moveRange('a\n\nb\n', { from: 2, to: 2 }, 0).text).toBe('b\n\na\n');
  });

  it('does not let a moved paragraph become the neighbour’s next line', () => {
    // The failure `appendBlock` names for the cross-note case, in one document:
    // prose written straight under prose *is* that paragraph's next line.
    expect(moveRange('甲。\n\n乙。\n', { from: 0, to: 0 }, 3).text).toBe('乙。\n\n甲。\n');
  });

  it('leaves two list items together, because a blank would separate the list', () => {
    expect(moveRange('- 甲\n- 乙\n- 丙\n', { from: 2, to: 2 }, 0).text).toBe(
      '- 丙\n- 甲\n- 乙\n',
    );
  });
});

describe('copyRange', () => {
  const content = 'a\nb\nc\nd\ne';

  it('writes the range where it was dropped and leaves the original alone', () => {
    /*
     * Option held while dragging (`ADR-0112`): Apple's rule is that this is what
     * makes a drop *copy* rather than move — "copied content exists in both
     * locations" (R71).
     */
    expect(copyRange(content, { from: 0, to: 0 }, 3)).toEqual({
      text: 'a\nb\nc\na\nd\ne',
      from: 3,
      to: 3,
    });
  });

  it('duplicates a paragraph right where it already is', () => {
    // The gaps a *move* refuses are exactly the ones a copy wants: dropping a
    // copy below its original is how a paragraph is duplicated.
    expect(copyRange(content, { from: 1, to: 1 }, 2).text).toBe('a\nb\nb\nc\nd\ne');
    expect(copyRange(content, { from: 1, to: 1 }, 1).text).toBe('a\nb\nb\nc\nd\ne');
  });

  it('copies a multi-line range in order, and says where the copy landed', () => {
    expect(copyRange(content, { from: 0, to: 1 }, 4)).toMatchObject({
      text: 'a\nb\nc\nd\na\nb\ne',
      from: 4,
      to: 5,
    });
  });

  it('does not treat the empty line a final newline casts as a place', () => {
    expect(copyRange('a\nb\nc\n', { from: 0, to: 0 }, 4).text).toBe('a\nb\nc\na\n');
  });

  it('ignores a target or a range that does not exist', () => {
    expect(copyRange(content, { from: 0, to: 1 }, -1).text).toBe(content);
    expect(copyRange(content, { from: 0, to: 1 }, 9).text).toBe(content);
    expect(copyRange(content, { from: 3, to: 1 }, 0).text).toBe(content);
    expect(copyRange(content, { from: 0, to: 9 }, 2).text).toBe(content);
  });
});

describe('cutRange', () => {
  const content = '甲。\n\n乙。\n\n丙。';

  it('takes the lines out and hands them back', () => {
    expect(cutRange(content, { from: 2, to: 2 })).toEqual({ text: '甲。\n\n丙。', block: '乙。' });
  });

  it('drops one of the blank lines the cut left behind', () => {
    // Removing a paragraph from between two others does not leave a double gap.
    expect(cutRange(content, { from: 2, to: 2 }).text).toBe('甲。\n\n丙。');
  });

  it('leaves a deliberate run of blank lines alone', () => {
    const spaced = '甲。\n\n\n乙。\n\n丙。';

    // Only the pair *around* the cut is tidied, and only by one line.
    expect(cutRange(spaced, { from: 3, to: 3 }).text).toBe('甲。\n\n\n丙。');
  });

  it('cuts a multi-line block, and the whole document', () => {
    expect(cutRange('甲。\n乙。\n丙。', { from: 0, to: 1 })).toEqual({
      text: '丙。',
      block: '甲。\n乙。',
    });
    expect(cutRange('只有一段。', { from: 0, to: 0 })).toEqual({ text: '', block: '只有一段。' });
  });

  it('cuts nothing when the range is not one', () => {
    expect(cutRange(content, { from: 3, to: 1 })).toEqual({ text: content, block: '' });
    expect(cutRange(content, { from: 0, to: 9 })).toEqual({ text: content, block: '' });
  });
});

describe('appendBlock', () => {
  it('puts the block in its own paragraph', () => {
    // Straight under the last line it would become part of that paragraph.
    expect(appendBlock('甲。\n', '乙。')).toBe('甲。\n\n乙。\n');
    expect(appendBlock('甲。', '乙。')).toBe('甲。\n\n乙。\n');
  });

  it('adds nothing but the block to an empty document', () => {
    expect(appendBlock('', '乙。')).toBe('乙。\n');
    expect(appendBlock('\n\n', '乙。')).toBe('乙。\n');
  });

  it('does not add a paragraph break for a block that is only whitespace', () => {
    expect(appendBlock('甲。\n', '   ')).toBe('甲。\n');
  });
});

describe('insertBlockAt', () => {
  it('puts the block in its own paragraph, in the middle of a document', () => {
    /*
     * The same rule an append follows, one line up: a block written straight
     * under another paragraph becomes part of it, and the blank lines the user
     * already had above the insertion point are collapsed rather than kept.
     */
    expect(insertBlockAt(['甲。', '', '* 乙', '丙。'], 2, ['- 引用'])).toEqual([
      '甲。',
      '',
      '- 引用',
      '',
      '* 乙',
      '丙。',
    ]);
  });

  it('appends when the index is the end, and starts an empty document', () => {
    expect(insertBlockAt(['甲。'], 1, ['乙。'])).toEqual(['甲。', '', '乙。']);
    expect(insertBlockAt([], 0, ['甲。'])).toEqual(['甲。']);
  });

  it('tolerates an index outside the document rather than losing the block', () => {
    // A section that moved between the read and the write must not drop what
    // the user gathered; the block lands at the nearest end.
    expect(insertBlockAt(['甲。'], 9, ['乙。'])).toEqual(['甲。', '', '乙。']);
    expect(insertBlockAt(['甲。'], -3, ['乙。'])).toEqual(['乙。', '', '甲。']);
  });
});

describe('continueList', () => {
  it('repeats the bullet, so writing a list does not mean typing markers', () => {
    expect(continueList('- milk', 6)).toEqual({ text: '- milk\n- ', caret: 9 });
  });

  it('starts the next item unchecked, however the last one ended', () => {
    expect(continueList('- [X] done', 10)?.text).toBe('- [X] done\n- [ ] ');
    expect(continueList('- [-] half', 10)?.text).toBe('- [-] half\n- [ ] ');
  });

  it('keeps the depth of a nested item', () => {
    expect(continueList('  - nested', 10)?.text).toBe('  - nested\n  - ');
  });

  it('numbers an ordered list on', () => {
    expect(continueList('1. first', 8)?.text).toBe('1. first\n2. ');
    expect(continueList('3) third', 8)?.text).toBe('3) third\n4) ');
    expect(continueList('9. ninth', 8)?.text).toBe('9. ninth\n10. ');
  });

  it('splits an item at the caret instead of dropping the tail', () => {
    const result = continueList('- milk and eggs', 8);

    expect(result).toEqual({ text: '- milk a\n- nd eggs', caret: 11 });
  });

  it('ends the list when the item is empty', () => {
    // There has to be a way out of a continuation without reaching for a mouse.
    expect(continueList('- ', 2)).toEqual({ text: '', caret: 0 });
    expect(continueList('a\n- ', 4)).toEqual({ text: 'a\n', caret: 2 });
  });

  it('leaves prose alone, so Enter stays ordinary typing', () => {
    expect(continueList('just a sentence', 15)).toBeNull();
  });

  it('does not treat a headline as a bullet', () => {
    // `*` starts a headline in Org, and Enter after one begins a paragraph.
    expect(continueList('* Heading', 9)).toBeNull();
    expect(continueList('** TODO Nested', 14)).toBeNull();
  });

  it('does not continue a line that only looks like a list item', () => {
    expect(continueList('* [ ] not a task', 16)).toBeNull();
    expect(continueList('-not a list', 11)).toBeNull();
    expect(continueList('－ not a list', 12)).toBeNull();
  });

  it('does nothing when the caret is inside the marker', () => {
    expect(continueList('- milk', 1)).toBeNull();
    expect(continueList('- [ ] milk', 3)).toBeNull();
  });

  it('ignores a caret outside the text', () => {
    expect(continueList('- milk', -1)).toBeNull();
    expect(continueList('- milk', 99)).toBeNull();
  });
});
