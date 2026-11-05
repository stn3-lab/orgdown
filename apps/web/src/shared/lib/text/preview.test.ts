import { describe, expect, it } from 'vitest';
import { cutPreview, plainLine, previewOf, readableText } from './preview';

describe('plainLine', () => {
  it('shows the words of a line, not its markup', () => {
    /*
     * A preview is not the document (`ADR-0144`). Showing `*bold*` would be
     * showing the file — and showing `* 为什么有效` on a canvas card, which is
     * the defect this rule replaced, made the workbench look like a terminal.
     */
    expect(plainLine('* 这周的想法')).toBe('这周的想法');
    expect(plainLine('  见 [[orgdown://note/other][另一篇文稿]]，重点是 =间隔重复=。')).toBe(
      '见 另一篇文稿，重点是 间隔重复。',
    );
    // Without a label, an internal target is its own name.
    expect(plainLine('[[orgdown://journal/entry-1]]')).toBe('orgdown://journal/entry-1');
    expect(plainLine('  - [ ] 一个待办')).toBe('一个待办');
    expect(plainLine('  - [x] 做完了')).toBe('做完了');
    expect(plainLine('1. 第一步')).toBe('第一步');
    expect(plainLine('TODO [#A] 写报告')).toBe('写报告');
    /*
     * A headline's trailing tag is where the line sits, not what it says; an
     * inline `#灵感` is part of the sentence — the app's own tags are written
     * that way, and the card's chips already name them.
     */
    expect(plainLine('记下一句 :灵感:')).toBe('记下一句');
    expect(plainLine('记下一句 #灵感')).toBe('记下一句 #灵感');
  });

  it('flattens the whitespace a file may carry', () => {
    expect(plainLine('  一行    里  的空格\t')).toBe('一行 里 的空格');
  });

  it('says a timestamp as a reader would', () => {
    expect(plainLine('会议 <2026-10-28 Wed 14:00-15:00> 缓存方案评审')).toBe(
      '会议 2026年10月28日 周三 14:00–15:00 缓存方案评审',
    );
  });
});

describe('readableText', () => {
  it('leaves out what says where the document is rather than what it says', () => {
    const text = [
      '# export setup',
      '#+TITLE: 读完之后',
      '#+STATUS: shaping',
      ':PROPERTIES:',
      ':ID: abc',
      ':END:',
      '-----',
      '读完之后的想法',
    ].join('\n');

    expect(readableText(text)).toBe('读完之后的想法');
  });

  it('keeps a hash that starts prose', () => {
    // Org comments require whitespace after `#`; `#灵感` is a tag in a sentence.
    expect(readableText('#灵感\n正文')).toBe('#灵感 正文');
  });

  it('leaves out code, keeps prose, and skips a picture on its own line', () => {
    const text = [
      '[[file:journal/attachments/diagram.png][diagram.png]]',
      '#+begin_src js',
      'const x = 1;',
      '#+end_src',
      '#+begin_quote',
      '别人说过的一句话',
      '#+end_quote',
      '自己写的结论',
    ].join('\n');

    // Code is not prose; a quote is; the picture is the card's cover.
    expect(readableText(text)).toBe('别人说过的一句话 自己写的结论');
  });

  it('skips the document’s own title, which is shown above the preview', () => {
    const text = ['* 读完之后', '  见另一篇。'].join('\n');

    expect(readableText(text, '读完之后')).toBe('见另一篇。');
    // The title as the file spells it or as the document says it are the same
    // words to somebody reading.
    expect(readableText('读完之后\n见另一篇。', '读完之后')).toBe('见另一篇。');
    // A line that merely contains the title is prose.
    expect(readableText('读完之后又想起一件事', '读完之后')).toBe('读完之后又想起一件事');
  });

  it('flattens the rest into one line', () => {
    expect(readableText('第一行\n第二行\n\n第三行')).toBe('第一行 第二行 第三行');
  });

  it('keeps a table’s words and drops its rule row', () => {
    const text = ['| 间隔 | 用在什么上 |', '|------+------------|', '| 一天 | 当天的事 |'].join(
      '\n',
    );

    // A rule is punctuation; a row is cells. The excerpt keeps the relationship
    // without putting Org's column grammar on screen.
    expect(readableText(text)).toBe('间隔 · 用在什么上 一天 · 当天的事');
  });
});

describe('previewOf', () => {
  it('keeps a short document as it is', () => {
    expect(previewOf('短的一句话')).toBe('短的一句话');
    expect(previewOf('#+TITLE: T\n\n短的一句话')).toBe('短的一句话');
  });

  it('cuts at a sentence, then at a space, never mid-word', () => {
    const sentenced = previewOf('第一句。第二句。'.repeat(30));
    expect(sentenced.endsWith('。…')).toBe(true);
    expect(sentenced.length).toBeLessThanOrEqual(142);

    const words = previewOf('word '.repeat(60));
    expect(words.endsWith('…')).toBe(true);
    expect(words).not.toMatch(/wor…$/u);

    // A wall of text with nothing to break on stops at the limit.
    expect(previewOf('前'.repeat(200))).toBe(`${'前'.repeat(140)}…`);
    // The limit is a parameter, because a caller may need a shorter label.
    expect(previewOf('一二三四五', { limit: 3 })).toBe('一二三…');
  });

  it('takes the title out of the preview when the surface prints it above', () => {
    const text = ['* 周回顾', '* 什么时候再看一次', '  到了那天再说。'].join('\n');
    expect(previewOf(text)).toBe('周回顾 什么时候再看一次 到了那天再说。');
    expect(previewOf(text, { skip: '周回顾' })).toBe('什么时候再看一次 到了那天再说。');
  });
});

describe('cutPreview', () => {
  it('cuts text that has already been made readable', () => {
    // The seam the cards use, so a card pays for one pass over the document and
    // not two (`ADR-0144`).
    expect(cutPreview('已经是一行的文字')).toBe('已经是一行的文字');
  });
});
