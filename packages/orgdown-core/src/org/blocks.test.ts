import { describe, expect, it } from 'vitest';
import { findNamedBlock, namedBlocks } from './blocks.ts';

describe('namedBlocks', () => {
  it('names the element that follows the keyword', () => {
    const blocks = namedBlocks(
      ['#+NAME: 间隔的那句话', '每次"想起来"都在加固那条路径。', '', '别的段落'].join('\n'),
    );

    expect(blocks).toEqual([
      {
        name: '间隔的那句话',
        line: 0,
        contentLine: 1,
        title: '每次"想起来"都在加固那条路径。',
      },
    ]);
  });

  it('finds names inside a subtree, indented or not', () => {
    // Where a paragraph lives in the document does not change what names it.
    const blocks = namedBlocks(
      ['* 标题', '  #+NAME: 表一', '  | 间隔 | 用处 |', '#+NAME: 结尾', '最后一句'].join('\n'),
    );

    expect(blocks.map((block) => block.name)).toEqual(['表一', '结尾']);
    expect(blocks[0]?.contentLine).toBe(2);
  });

  it('ignores a name with nothing after it', () => {
    // There would be nothing to send a reader to.
    expect(namedBlocks('#+NAME: 空的')).toEqual([]);
    expect(namedBlocks('#+NAME:   \n正文')).toEqual([]);
  });

  it('reads several names, in order', () => {
    const blocks = namedBlocks(
      ['#+NAME: 一', '第一段', '#+NAME: 二', '第二段'].join('\n'),
    );

    expect(blocks.map((block) => block.name)).toEqual(['一', '二']);
  });
});

describe('findNamedBlock', () => {
  const content = ['#+NAME: 间隔的那句话', '每次"想起来"都在加固那条路径。'].join('\n');

  it('finds a block by name', () => {
    expect(findNamedBlock(content, '间隔的那句话')?.contentLine).toBe(1);
  });

  it('ignores case and surrounding spaces', () => {
    // A name is a label a person types.
    const english = '#+NAME: Interval\nA sentence.';

    expect(findNamedBlock(english, ' interval ')?.name).toBe('Interval');
    expect(findNamedBlock(content, ' 间隔的那句话 ')?.line).toBe(0);
  });

  it('reports nothing for an unknown or empty name', () => {
    expect(findNamedBlock(content, '不存在')).toBeNull();
    expect(findNamedBlock(content, '   ')).toBeNull();
  });

  it('answers with the first block when a name is used twice', () => {
    // The user's ambiguity, resolved by document order rather than by editing
    // what they wrote (`ADR-0018`).
    const twice = ['#+NAME: 同名', '第一段', '#+NAME: 同名', '第二段'].join('\n');

    expect(findNamedBlock(twice, '同名')?.contentLine).toBe(1);
  });
});
