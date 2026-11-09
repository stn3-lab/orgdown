import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { namedBlockNames } from '@orgdown/orgdown-core';
import { headingLevelOf, hiddenSpans, previewSpans } from './live-preview';
import { orgStructure, previewBlocksFromStructure, structureOf } from './org-structure';

/** A caret at one offset. */
const caret = (offset: number) => [{ from: offset, to: offset }];

/** Reads preview blocks through the same structural field the editor uses. */
const previewBlocks = (content: string, drawValues = false, drawMetadata = false) => {
  const state = EditorState.create({ doc: content, extensions: [orgStructure] });
  return previewBlocksFromStructure(
    state,
    structureOf(state),
    drawValues,
    drawMetadata,
  );
};

describe('previewSpans', () => {
  it('offers the markers of an emphasis, and the span they belong to', () => {
    // `say *bold* here`: the markers are 4 and 9, and both belong to the same
    // element, so the two of them come back together.
    expect(previewSpans('say *bold* here')).toEqual([
      { kind: 'hide', from: 4, to: 5, element: { from: 4, to: 10 } },
      { kind: 'hide', from: 9, to: 10, element: { from: 4, to: 10 } },
    ]);
  });

  it('offers the stars of a heading, belonging to the whole line', () => {
    /*
     * A heading *is* the line, so the level's punctuation is revealed when the
     * caret is anywhere on it. The space after the stars goes with them — Org
     * requires it, and a heading drawn without it would look indented.
     */
    expect(previewSpans('* TODO 写东西')).toEqual([
      {
        kind: 'hide',
        from: 0,
        to: 2,
        element: { from: 0, to: 10 },
        headingLevel: 1,
      },
    ]);
  });

  it('offers a written link, keeping what it reads as', () => {
    const line = 'read [[https://example.com][docs]] today';

    expect(previewSpans(line)).toEqual([
      {
        kind: 'label',
        from: 5,
        to: 34,
        element: { from: 5, to: 34 },
        label: 'docs',
        isExternal: true,
        // The target travels with the drawn label so a hover preview can ask
        // what is on the other end of it (`ADR-0056`); a web link has no
        // reference of ours to carry.
        reference: null,
      },
    ]);
  });

  it('carries the reference a written internal link points at', () => {
    // The brackets are hidden, so once the label is drawn this is the only place
    // that still knows where the link goes.
    expect(previewSpans('see [[orgdown://note/周回顾][周回顾]]')[0]).toMatchObject({
      kind: 'label',
      reference: 'orgdown://note/周回顾',
    });
  });

  it('gives a bare name the reference of a note called that', () => {
    /*
     * `ADR-0151`: `[[间隔重复]]` is how somebody with an Org vault points at a
     * document of their own. The brackets are hidden once the label is drawn, so
     * this reference is what keeps the drawn link a link — the hover preview
     * finds it by that attribute (`ADR-0056`).
     */
    expect(previewSpans('see [[间隔重复]]')[0]).toMatchObject({
      kind: 'label',
      label: '间隔重复',
      reference: 'orgdown://note/间隔重复',
    });
  });

  it('leaves a name to the block that took it', () => {
    /*
     * `ADR-0018`, read the way the document reads it: a `#+NAME:` block of this
     * document owns its name, so a link spelled that way points at the block,
     * not at a note — and the editor has nowhere to go from there.
     */
    const names = namedBlockNames(['#+NAME: 间隔重复', '| 表 |', ''].join('\n'));

    expect(previewSpans('see [[间隔重复]]', undefined, names)[0]).toMatchObject({
      kind: 'label',
      reference: null,
    });
  });

  it('draws a name as the note the workspace says it names', () => {
    /*
     * `ADR-0153`: the editor draws the same link the reading surface does, so it
     * has to ask the same question — a note whose file is called something else
     * must not become a hover preview that finds nothing.
     */
    expect(
      previewSpans('see [[Reading notes]]', undefined, undefined, () => 'notes-about-reading')[0],
    ).toMatchObject({ kind: 'label', reference: 'orgdown://note/notes-about-reading' });
  });

  it('offers a footnote citation as a point after its marker', () => {
    expect(previewSpans('A claim[fn:source].')).toContainEqual({
      kind: 'reference-point',
      from: 18,
      to: 18,
      element: { from: 18, to: 18 },
    });

    // A line-start definition describes a note; it does not cite one.
    expect(previewSpans('[fn:source] The definition.')).toEqual([]);
  });

  it('offers the delimiters of a code span, keeping its contents', () => {
    // A code span keeps the chip and loses the `=`: the background says "this is
    // literal", and the delimiters are punctuation, exactly as for emphasis.
    expect(previewSpans('use =const x= here')).toEqual([
      { kind: 'hide', from: 4, to: 5, element: { from: 4, to: 13 } },
      { kind: 'hide', from: 12, to: 13, element: { from: 4, to: 13 } },
    ]);
  });

  it('offers a checkbox as something to tick', () => {
    // The reading surface has drawn a real checkbox for a while; the editor
    // drew `[ ]`. Both now ask for a control, and the marker is the element, so
    // writing elsewhere on the line leaves the box alone (`ADR-0289`).
    expect(previewSpans('- [ ] buy milk')).toEqual([
      // The item's own marker, which the reading surface draws as a bullet
      // (`ADR-0053`) and the editor drew as a `-`.
      { kind: 'bullet', from: 0, to: 1, element: { from: 0, to: 1 } },
      {
        kind: 'checkbox',
        from: 2,
        to: 5,
        element: { from: 2, to: 5 },
        state: 'empty',
      },
    ]);
    expect(previewSpans('- [X] buy milk')[1]).toMatchObject({ kind: 'checkbox', state: 'done' });
    expect(previewSpans('- [-] buy milk')[1]).toMatchObject({
      kind: 'checkbox',
      state: 'partial',
    });
  });

  it('offers an item’s marker as a bullet, but never a number', () => {
    // The reading surface draws `•`; the editor drew the three characters. The
    // indentation is not part of the bullet, so a nested item keeps its depth.
    expect(previewSpans('- 牛奶')).toEqual([
      { kind: 'bullet', from: 0, to: 1, element: { from: 0, to: 1 } },
    ]);
    expect(previewSpans('  + 鸡蛋')).toEqual([
      { kind: 'bullet', from: 2, to: 3, element: { from: 2, to: 3 } },
    ]);
    // `3.` is a number somebody chose; a bullet would throw it away.
    expect(previewSpans('3. 第三步')).toEqual([]);
    // A heading is not a list item, however much `*` looks like one.
    expect(previewSpans('* 标题')).toEqual([
      {
        kind: 'hide',
        from: 0,
        to: 2,
        element: { from: 0, to: 4 },
        headingLevel: 1,
      },
    ]);
  });

  it('offers an attachment as the attachment', () => {
    expect(previewSpans('看 [[file:journal/attachments/a.png][截图]]')).toEqual([
      {
        kind: 'media',
        from: 2,
        to: 40,
        element: { from: 2, to: 40 },
        path: 'journal/attachments/a.png',
        label: '截图',
      },
    ]);
  });

  it('offers a paper as the paper, and a file it cannot draw as a name', () => {
    /*
     * A PDF is a document the writer put there to read (`F-OE-006` US1), so the
     * editor draws it like any other attachment; a file nobody can draw — a
     * `.docx`, a `.zip` — stays a label.
     */
    expect(previewSpans('看 [[file:journal/attachments/handout.pdf][讲义]]')[0]).toMatchObject({
      kind: 'media',
      path: 'journal/attachments/handout.pdf',
    });
    expect(previewSpans('看 [[file:journal/attachments/notes.docx][草稿]]')[0]).toMatchObject({
      kind: 'label',
      label: '草稿',
    });
  });

  it('offers nothing for text that only looks like markup', () => {
    expect(previewSpans('the price is 5 * 3 dollars')).toEqual([]);
  });
});

describe('hiddenSpans', () => {
  const line = 'a *bold* and [[https://example.com][docs]]';

  it('keeps the syntax of the element the caret is inside', () => {
    // The caret is in the emphasis; the link still reads as its label.
    const hidden = hiddenSpans(previewSpans(line), caret(5));

    expect(hidden.map((span) => span.kind)).toEqual(['label']);
  });

  it('draws everything the caret is not in', () => {
    const hidden = hiddenSpans(previewSpans(line), caret(0));

    // Two markers to drop, and one link to draw as its label.
    expect(hidden.map((span) => span.kind)).toEqual(['hide', 'hide', 'label']);
  });

  it('keeps everything when the selection covers it', () => {
    expect(hiddenSpans(previewSpans('a *bold* b'), [{ from: 0, to: 10 }])).toEqual([]);
  });
});

describe('previewSpans with values drawn as shapes', () => {
  it('leaves everything as written when the workspace has not asked', () => {
    // The default is the file's own spelling (`ADR-0044` §3): a priority keeps
    // its brackets and a stamp keeps its characters.
    expect(previewSpans('* TODO [#A] 写东西')).toEqual([
      {
        kind: 'hide',
        from: 0,
        to: 2,
        element: { from: 0, to: 15 },
        headingLevel: 1,
      },
    ]);
    expect(previewSpans('开会 <2026-09-21 Mon> 别忘了', undefined, undefined, undefined, false)).toEqual([]);
  });

  it('leaves out the brackets around a priority, keeping the cookie', () => {
    const spans = previewSpans(
      '* TODO [#A] 写东西',
      undefined,
      undefined,
      undefined,
      true,
    );
    // The stars of the heading, then the two brackets — both belonging to the
    // priority, so putting the caret on the cookie brings `[#A]` back whole.
    expect(spans.filter((span) => span.kind === 'hide')).toEqual([
      {
        kind: 'hide',
        from: 0,
        to: 2,
        element: { from: 0, to: 15 },
        headingLevel: 1,
      },
      { kind: 'hide', from: 7, to: 8, element: { from: 7, to: 11 } },
      { kind: 'hide', from: 10, to: 11, element: { from: 7, to: 11 } },
    ]);
  });

  it('leaves out the colons around a headline’s tag list', () => {
    const line = '* 读书 :方法:技术:';
    const spans = previewSpans(line, undefined, undefined, undefined, true).filter(
      (span) => span.kind === 'hide',
    );
    // The stars, the colon before each name, and the one that closes the list.
    expect(spans.map((span) => line.slice(span.from, span.to))).toEqual(['* ', ':', ':', ':']);
  });

  it('draws a moment in words, as one value standing for the whole stamp', () => {
    const line = '开会 <2026-09-21 Mon> 别忘了';
    expect(
      previewSpans(line, undefined, undefined, undefined, true).filter(
        (span) => span.kind === 'value',
      ),
    ).toEqual([
      {
        kind: 'value',
        from: 3,
        to: 19,
        element: { from: 3, to: 19 },
        text: '2026年9月21日 周一',
        className: 'text-text-secondary',
      },
    ]);
  });

  it('leaves a moment alone when saying it would drop something', () => {
    // `+1w` has nowhere to go in a spoken form, and core refuses to offer one.
    expect(
      previewSpans('跑步 <2026-09-21 Mon +1w>', undefined, undefined, undefined, true).filter(
        (span) => span.kind === 'value',
      ),
    ).toEqual([]);
  });

  it('says a planning line in words, as the reading surface does', () => {
    expect(
      previewSpans('  DEADLINE: <2026-09-21 Mon>', undefined, undefined, undefined, true, '2026-09-14'),
    ).toEqual([
      {
        kind: 'value',
        from: 0,
        to: 28,
        element: { from: 0, to: 28 },
        text: '截止 9月21日',
        className: 'text-text-secondary',
      },
    ]);
  });
});

describe('previewBlocks with values drawn as shapes', () => {
  it('offers a property drawer as one source region', () => {
    const content = ['* 一篇文稿', ':PROPERTIES:', ':ID: 42', ':SOURCE_URL: https://a.example', ':END:'].join(
      '\n',
    );

    expect(previewBlocks(content, false)).toEqual([
      {
        kind: 'information',
        from: content.indexOf(':PROPERTIES:'),
        to: content.length,
        startLine: 1,
        endLine: 4,
        label: 'PROPERTIES',
        closed: true,
        shape: 'drawer',
        defaultExpanded: false,
      },
    ]);
    expect(previewBlocks(content, true)).toEqual(previewBlocks(content, false));
  });

  it('keeps an empty drawer as a folded source line', () => {
    const content = ['* 文稿', ':PROPERTIES:', ':END:'].join('\n');

    expect(previewBlocks(content, true)).toEqual([
      {
        kind: 'information',
        from: content.indexOf(':PROPERTIES:'),
        to: content.length,
        startLine: 1,
        endLine: 2,
        label: 'PROPERTIES',
        closed: true,
        shape: 'drawer',
        defaultExpanded: false,
      },
    ]);
  });
});

describe('previewBlocks', () => {
  it('offers an include as a line of its own, to draw under the directive', () => {
    /*
     * `F-OE-006` US5: the directive is the user's text and stays where it is,
     * and the widget is placed at the **end of that line** — which is why the
     * block reports a range rather than a replacement.
     */
    const blocks = previewBlocks('#+TITLE: 一章\n\n#+INCLUDE: "notes/b.org"\n\n后面的话');

    expect(blocks).toEqual([
      {
        kind: 'include',
        // `#+TITLE: 一章\n` is 13 characters, then a blank line, then the
        // directive: the block's range is the line the widget is placed after.
        from: 13,
        to: 37,
        startLine: 2,
        endLine: 2,
        directive: {
          file: 'notes/b.org',
          pointer: null,
          lines: null,
          onlyContents: false,
          minlevel: null,
          refusals: [],
        },
        written: '#+INCLUDE: "notes/b.org"',
      },
    ]);
  });

  it('offers nothing for a line that only mentions the keyword', () => {
    expect(previewBlocks('正文里提到 #+INCLUDE: 这个词')).toEqual([]);
  });

  it('offers a table as one range of lines, with what to draw', () => {
    const content = ['一句话', '| 名字 | 数 |', '|:-----+---:|', '| 甲 | 1 |', '', '之后'].join('\n');

    const [block] = previewBlocks(content);

    expect(block).toMatchObject({
      startLine: 1,
      endLine: 3,
      // `一句话\n` is 4 characters, so the table starts at offset 4.
      from: 4,
      to: content.indexOf('\n\n'),
      table: {
        rows: [
          ['名字', '数'],
          ['甲', '1'],
        ],
        headCount: 1,
        alignments: ['left', 'right'],
      },
    });
  });

  it('offers nothing when there is no block', () => {
    expect(previewBlocks('只是几行散文\n没有表格')).toEqual([]);
  });

  it('offers a delimited block with its two marker lines', () => {
    const content = ['#+BEGIN_SRC python', 'print(1)', '#+END_SRC', '之后'].join('\n');

    const [block] = previewBlocks(content);

    expect(block).toMatchObject({
      kind: 'delimited',
      name: 'SRC',
      argument: 'python',
      startLine: 0,
      endLine: 2,
      startMarker: { from: 0, to: 18 },
      endMarker: { from: 28, to: 37 },
    });
  });

  it('leaves the closing marker out when nothing closed the block', () => {
    // Org reads an unclosed block to the end of the file, so there is no marker
    // line to fold — only the opening one.
    expect(previewBlocks('#+BEGIN_QUOTE\n还没有结束')[0]).toMatchObject({
      kind: 'delimited',
      name: 'QUOTE',
      endMarker: null,
    });
  });

  it('finds a table at the very start', () => {
    // To the end of the last row, not the start of it.
    expect(previewBlocks('| a |\n| b |')[0]).toMatchObject({ from: 0, to: 11 });
  });
});

describe('previewBlocks with document information', () => {
  it('folds the whole structural preamble into one locator', () => {
    const content = [
      '# export setup',
      '#+TITLE: A title',
      '#+AUTHOR: San',
      '# #+OPTIONS: toc:3',
      '#+LATEX_HEADER: \\usepackage{bookmark}',
      '#+LATEX_HEADER: \\usepackage{xeCJK}',
      '',
      '* Notes',
    ].join('\n');

    const information = previewBlocks(content, false, true).filter(
      (block) => block.kind === 'information',
    );

    expect(information).toEqual([
      {
        kind: 'information',
        from: 0,
        to: content.indexOf('\n\n* Notes'),
        startLine: 0,
        endLine: 5,
        label: '文档信息 · 3 项 · 6 行',
        closed: true,
        shape: 'preamble',
        defaultExpanded: false,
      },
    ]);
  });

  it('keeps metadata under a heading separate and leaves body comments as source', () => {
    const content = [
      '#+AUTHOR: San',
      '',
      '* Notes',
      '# a local note',
      '#+CUSTOM: body',
    ].join('\n');

    const information = previewBlocks(content, false, true).filter(
      (block) => block.kind === 'information',
    );

    expect(information).toEqual([
      expect.objectContaining({ label: '文档信息 · 1 项 · 1 行', endLine: 0 }),
      expect.objectContaining({ label: '信息 · CUSTOM', startLine: 4, endLine: 4 }),
    ]);
  });

  it('keeps adjacent body metadata as independently editable sources', () => {
    const content = [
      '* Notes',
      ':PROPERTIES:',
      ':ID: one',
      ':END:',
      '#+CUSTOM: body',
    ].join('\n');

    const information = previewBlocks(content, false, true).filter(
      (block) => block.kind === 'information',
    );

    expect(information).toEqual([
      expect.objectContaining({
        label: '属性 · 1',
        startLine: 1,
        endLine: 3,
        shape: 'drawer',
        defaultExpanded: false,
      }),
      expect.objectContaining({
        label: '信息 · CUSTOM',
        startLine: 4,
        endLine: 4,
        shape: 'keyword',
        defaultExpanded: false,
      }),
    ]);
  });

  it('folds component keywords without creating a locator on the line above', () => {
    const content = [
      '* Figures',
      '#+DOWNLOAD: screenshot',
      '[[file:images/shot.png]]',
    ].join('\n');

    expect(
      previewBlocks(content, false, true).filter((block) => block.kind === 'information'),
    ).toEqual([
      expect.objectContaining({
        kind: 'information',
        startLine: 1,
        endLine: 1,
        shape: 'keyword',
        defaultExpanded: false,
      }),
    ]);
  });

  it('keeps a table keyword as its own inline source above the table', () => {
    const content = [
      '* Results',
      '#+TABLE: quarterly',
      '| Quarter | Revenue |',
      '|---------+---------|',
      '| Q1      | 10      |',
    ].join('\n');

    expect(
      previewBlocks(content, false, true).filter((block) => block.kind === 'information'),
    ).toEqual([
      expect.objectContaining({
        kind: 'information',
        startLine: 1,
        endLine: 1,
        label: '信息 · TABLE',
        shape: 'keyword',
        defaultExpanded: false,
      }),
    ]);
  });

  it('represents a delimited block as its complete source, expanded by default', () => {
    const content = [
      '* Code',
      '#+BEGIN_SRC python :results output',
      'print(1)',
      '#+END_SRC',
    ].join('\n');

    expect(
      previewBlocks(content, false, true).filter((block) => block.kind === 'information'),
    ).toEqual([
      expect.objectContaining({
        kind: 'information',
        startLine: 1,
        endLine: 3,
        label: '块 · SRC · python :results output',
        shape: 'block',
        defaultExpanded: true,
        closed: true,
      }),
    ]);
  });
});

describe('headingLevelOf', () => {
  it('reads the depth of a heading', () => {
    expect(headingLevelOf('*** Three deep')).toBe(3);
    expect(headingLevelOf('not a heading')).toBeNull();
    // A line of prose starting with an asterisk and a space is a heading in Org,
    // which is why this answers with a level rather than nothing.
    expect(headingLevelOf('* Mostly prose')).toBe(1);
  });
});
