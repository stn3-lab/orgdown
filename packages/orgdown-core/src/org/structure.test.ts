import { describe, expect, it } from 'vitest';
import { blockPanelOf, documentBlocks, tableContent } from './structure.ts';

/** The blocks a document is made of, as `kind:start-end` strings. */
const shape = (content: string): readonly string[] =>
  documentBlocks(content).map((block) => `${block.kind}:${block.start}-${block.end}`);

describe('documentBlocks', () => {
  it('covers every line exactly once', () => {
    const content = [
      '#+TITLE: 笔记',
      '',
      '一段话，',
      '接着另一行。',
      '',
      '| a | b |',
      '|---+---|',
      '| 1 | 2 |',
      '',
      '#+BEGIN_QUOTE',
      '引用',
      '#+END_QUOTE',
    ].join('\n');

    const blocks = documentBlocks(content);
    const covered = blocks.flatMap((block) =>
      Array.from({ length: block.end - block.start + 1 }, (_, offset) => block.start + offset),
    );

    expect(covered).toEqual(content.split('\n').map((_, index) => index));
  });

  it('keeps a list inside the paragraph it belongs to', () => {
    // An item is a line-level fact (`listItemOf`); a run of items is still
    // prose until a host draws bullets.
    expect(shape('购物：\n- 牛奶\n- 鸡蛋\n\n之后一句')).toEqual([
      'paragraph:0-2',
      'blank:3-3',
      'paragraph:4-4',
    ]);
  });

  it('reads a table as one block, with the alignments Org wrote', () => {
    const content = ['| 名字 | 数 |', '|:-----|--:|', '| 甲 | 1 |'].join('\n');

    expect(documentBlocks(content)).toEqual([
      { kind: 'table', start: 0, end: 2, alignments: ['left', 'right'] },
    ]);
  });

  it('reads a block to its own end marker', () => {
    const content = ['#+BEGIN_SRC python', 'print(1)', '#+END_SRC', '之后'].join('\n');

    expect(documentBlocks(content)[0]).toEqual({
      kind: 'block',
      start: 0,
      end: 2,
      name: 'SRC',
      argument: 'python',
      closed: true,
    });
    expect(shape(content)[1]).toBe('paragraph:3-3');
  });

  it('runs an unclosed block to the end of the document', () => {
    // What Org reads, and better than quietly treating the rest as prose.
    expect(documentBlocks('#+BEGIN_QUOTE\n还没有结束')).toEqual([
      {
        kind: 'block',
        start: 0,
        end: 1,
        name: 'QUOTE',
        argument: '',
        closed: false,
      },
    ]);
  });

  it('keeps a drawer whole, and says whether it was closed', () => {
    const content = [':PROPERTIES:', ':ID: x', ':END:', '正文'].join('\n');

    expect(documentBlocks(content)[0]).toEqual({
      kind: 'drawer',
      start: 0,
      end: 2,
      name: 'PROPERTIES',
      closed: true,
    });
  });

  it('does not confuse a table row with prose that contains a pipe', () => {
    // `tableCells` is the rule, so this module does not have to have one.
    expect(shape('一句话 | 不是表格')).toEqual(['paragraph:0-0']);
  });

  it('handles an empty document', () => {
    expect(documentBlocks('')).toEqual([{ kind: 'blank', start: 0, end: 0 }]);
  });
});

describe('tableContent', () => {
  it('reads the rows, where the header ends, and the alignments', () => {
    const content = ['| 名字 | 数 |', '|:-----|--:|', '| 甲 | 1 |', '| 乙 | 2 |'].join('\n');

    expect(tableContent(content.split('\n'), 0, 3)).toEqual({
      rows: [
        ['名字', '数'],
        ['甲', '1'],
        ['乙', '2'],
      ],
      headCount: 1,
      alignments: ['left', 'right'],
    });
  });

  it('has no header without a rule, and no alignments either', () => {
    // Org only declares alignment in the rule; without one, the columns take
    // the table's own default, which is what a host decides.
    expect(tableContent(['| a | b |', '| 1 | 2 |'], 0, 1)).toEqual({
      rows: [
        ['a', 'b'],
        ['1', '2'],
      ],
      headCount: 0,
      alignments: null,
    });
  });
});

describe('blockPanelOf', () => {
  it('says which blocks are code and which are quotations', () => {
    // The reading surface and the editor both ask this, so a block cannot be a
    // mono panel in one place and prose in the other.
    expect(blockPanelOf('SRC')).toBe('code');
    expect(blockPanelOf('EXAMPLE')).toBe('code');
    expect(blockPanelOf('EXPORT')).toBe('code');
    expect(blockPanelOf('QUOTE')).toBe('quote');
    expect(blockPanelOf('VERSE')).toBe('quote');
  });

  it('reads the name the way Org does, whatever case it was written in', () => {
    // Org reads `#+begin_src` and `#+BEGIN_SRC` as the same block, so a panel
    // rule that only knew the upper-cased spelling would be a rule Org does not
    // have.
    expect(blockPanelOf('src')).toBe('code');
    expect(blockPanelOf('Quote')).toBe('quote');
  });

  it('has no panel for anything else', () => {
    // `null` is not a third kind: it means this block has no panel of its own,
    // which is what the reading surface does with a block it does not know.
    expect(blockPanelOf('CENTER')).toBeNull();
    expect(blockPanelOf('')).toBeNull();
  });
});
