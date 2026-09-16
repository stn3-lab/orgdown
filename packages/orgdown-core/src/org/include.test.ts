import { describe, expect, it } from 'vitest';
import {
  includeBodyOf,
  isWorkspaceIncludePath,
  readInclude,
  resolveInclude,
  resolveIncludes,
  splitDocument,
} from './include.ts';

/** A reader over a fixed set of files. */
const files = (contents: Readonly<Record<string, string>>) => {
  const read: string[] = [];
  return {
    read: async (path: string): Promise<string | null> => {
      read.push(path);
      return contents[path] ?? null;
    },
    asked: read,
  };
};

describe('reading an include line', () => {
  it('reads a quoted file, and treats the argument as a workspace path', () => {
    expect(readInclude('#+INCLUDE: "notes/间隔重复.org"')).toEqual({
      file: 'notes/间隔重复.org',
      pointer: null,
      lines: null,
      onlyContents: false,
      minlevel: null,
      refusals: [],
    });
    // Org's own manual writes it in quotes; a bare name costs nothing to accept.
    expect(readInclude('#+INCLUDE: notes/a.org')?.file).toBe('notes/a.org');
    expect(readInclude('  #+include: "notes/a.org"  ')?.file).toBe('notes/a.org');
  });

  it('reads a subtree pointer and a line range', () => {
    expect(readInclude('#+INCLUDE: "notes/a.org::* 线索"')).toMatchObject({
      file: 'notes/a.org',
      pointer: '* 线索',
    });
    expect(readInclude('#+INCLUDE: "notes/a.org" :lines "12-20"')?.lines).toEqual({
      from: 12,
      to: 20,
    });
    /*
     * Org's open forms, measured on Emacs 31.1 (`ox.el` splits the value on the
     * dash and treats an empty half as "beginning" or "end"): a trailing dash
     * runs to the end of the file, a leading dash starts at the top.
     */
    expect(readInclude('#+INCLUDE: "notes/a.org" :lines "7-"')?.lines).toEqual({
      from: 7,
      to: null,
    });
    expect(readInclude('#+INCLUDE: "notes/a.org" :lines "-7"')?.lines).toEqual({
      from: 1,
      to: 7,
    });
    expect(readInclude('#+INCLUDE: "notes/a.org" :lines "3-4"')?.lines).toEqual({
      from: 3,
      to: 4,
    });
    expect(readInclude('#+INCLUDE: "notes/a.org" :only-contents t')).toMatchObject({
      onlyContents: true,
    });
    expect(readInclude('#+INCLUDE: "notes/a.org" :minlevel 2')?.minlevel).toBe(2);
    expect(readInclude('#+INCLUDE: "notes/a.org" :lines "3-4" :minlevel 2')).toMatchObject({
      lines: { from: 3, to: 4 },
      minlevel: 2,
    });
    /*
     * Parameters this application does not implement are named, not dropped —
     * and so is a spelling Org would not read as a line range at all.
     */
    expect(readInclude('#+INCLUDE: "notes/a.org" :env example')?.refusals).toEqual([
      ':env 还没有实现',
    ]);
    expect(readInclude('#+INCLUDE: "notes/a.org" :lines 3-4')?.lines).toBeNull();
    expect(readInclude('#+INCLUDE: "notes/a.org" :lines 3-4')?.refusals[0]).toContain(
      '这个写法 Org 不认',
    );
  });

  it('is nothing when the line is not an include', () => {
    expect(readInclude('#+TITLE: 一章')).toBeNull();
    expect(readInclude('正文里提到 #+INCLUDE: 这个词')).toBeNull();
    expect(readInclude('#+INCLUDE:')).toBeNull();
    expect(readInclude('#+INCLUDE: ""')).toBeNull();
  });
});

describe('what may be included', () => {
  it('refuses anything that could leave the workspace', () => {
    expect(isWorkspaceIncludePath('notes/a.org')).toBe(true);
    for (const path of ['/etc/hosts', '../outside.org', 'notes/../../x', 'notes\\a.org', '', './a.org']) {
      expect(isWorkspaceIncludePath(path), path).toBe(false);
    }
  });

  it('takes a note’s body rather than its header', () => {
    /*
     * A note's `#+TITLE:`/`#+STATUS:` belong to the file, not to the passage
     * somebody is quoting: spliced into the middle of another document they
     * would sit where a reader expects prose.
     */
    const note = ['#+TITLE: 间隔重复', '#+STATUS: draft', '', '* 为什么有效', '忘记不是失败。', ''].join(
      '\n',
    );
    expect(includeBodyOf('notes/间隔重复.org', note)).toBe('* 为什么有效\n忘记不是失败。');
    /*
     * What belongs to the body stays, even when it is written with a `#+` on
     * it. A second header scan here used to drop the whole line — and a note
     * whose first body line is an include is exactly the shape somebody writes
     * when the note *is* a quotation.
     */
    const quoting = ['#+TITLE: 引用的一篇', '', '#+INCLUDE: "notes/间隔重复.org"', '还有我的一句话'].join(
      '\n',
    );
    expect(includeBodyOf('notes/引用的一篇.org', quoting)).toBe(
      '#+INCLUDE: "notes/间隔重复.org"\n还有我的一句话',
    );
    const named = ['#+TITLE: 带名字的块', '', '#+NAME: 一段', '被命名的内容'].join('\n');
    expect(includeBodyOf('notes/带名字的块.org', named)).toBe('#+NAME: 一段\n被命名的内容');
    // `#+STATUS:` is a preamble keyword of the file, not the first line of a body.
    expect(includeBodyOf('notes/草稿.org', '#+TITLE: 草稿\n#+STATUS: draft\n\n正文')).toBe('正文');
    // A file that is not a note is taken as it stands.
    expect(includeBodyOf('journal/attachments/片段.md', '# 标题\n正文\n')).toBe('# 标题\n正文\n');
  });
});

describe('splitting a document where somebody else’s text was asked for', () => {
  it('keeps the runs between directives, and the line each directive was', () => {
    /*
     * The reading surfaces that draw a passage in a frame of its own need the
     * cuts without the reading (`F-OE-006` US5), and the cuts have to be the
     * ones the resolver makes: a second scan in the interface would be a second
     * answer to "what is a directive".
     */
    expect(
      splitDocument('我的开头\n#+INCLUDE: "notes/b.org"\n我的结尾\n#+INCLUDE: notes/c.org'),
    ).toEqual([
      { kind: 'text', text: '我的开头' },
      {
        kind: 'include',
        directive: {
          file: 'notes/b.org',
          pointer: null,
          lines: null,
          onlyContents: false,
          minlevel: null,
          refusals: [],
        },
        written: '#+INCLUDE: "notes/b.org"',
        // At the top of the document the child level is 1 (`ADR-0190`).
        inducedLevel: 1,
      },
      { kind: 'text', text: '我的结尾' },
      {
        kind: 'include',
        directive: {
          file: 'notes/c.org',
          pointer: null,
          lines: null,
          onlyContents: false,
          minlevel: null,
          refusals: [],
        },
        written: '#+INCLUDE: notes/c.org',
        inducedLevel: 1,
      },
    ]);
  });

  it('says which level a directive sits at, from the headline above it', () => {
    /*
     * Org brings an included file in at the child level of the headline the
     * `#+INCLUDE:` is written under, so a section that quotes a whole note does
     * not have the note's headings appear at its own level (`ADR-0190`).
     */
    const slices = splitDocument(
      ['* 一节', '#+INCLUDE: "notes/a.org"', '** 更深的一节', '#+INCLUDE: "notes/b.org"'].join('\n'),
    );

    expect(slices.filter((slice) => slice.kind === 'include').map((slice) => slice.inducedLevel)).toEqual([
      2, 3,
    ]);
  });

  it('is one run when there is nothing to expand', () => {
    expect(splitDocument('只是一段话\n第二行')).toEqual([
      { kind: 'text', text: '只是一段话\n第二行' },
    ]);
    // A word in the middle of a sentence is not a directive, and a document with
    // no lines at all still has one run — the resolver's shape, unchanged.
    expect(splitDocument('正文里提到 #+INCLUDE: 这个词')).toEqual([
      { kind: 'text', text: '正文里提到 #+INCLUDE: 这个词' },
    ]);
    expect(splitDocument('')).toEqual([{ kind: 'text', text: '' }]);
  });
});

describe('resolving a document', () => {
  it('puts another file’s text in place of the line, as a region of its own', async () => {
    /*
     * The parts are the point (`F-OE-006` US5): a reader draws another file's
     * text as a region with its source named, not as lines of the document the
     * user is editing — a checkbox inside it belongs to the other file.
     */
    const { read, asked } = files({ 'notes/b.org': '#+TITLE: B\n\nB 的正文' });

    const resolved = await resolveIncludes('我的开头\n#+INCLUDE: "notes/b.org"\n我的结尾', read);

    expect(asked).toEqual(['notes/b.org']);
    expect(resolved.parts).toEqual([
      { kind: 'text', text: '我的开头' },
      { kind: 'include', source: 'notes/b.org', text: 'B 的正文', failure: null },
      { kind: 'text', text: '我的结尾' },
    ]);
    expect(resolved.text).toBe('我的开头\nB 的正文\n我的结尾');
  });

  it('takes the part a directive asks for', async () => {
    const body = ['一', '二', '三', '四', '五'].join('\n');
    const { read } = files({ 'notes/a.org': body });

    /*
     * Org's range is **half-open**, measured on Emacs 31.1: `:lines "2-4"` keeps
     * lines 2 and 3, because the region Org narrows ends where line 4 starts.
     * The old rule here took both ends, which is one line more than the document
     * the author saw in Emacs.
     */
    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "2-4"', read)).text).toBe('二\n三');
    // A range past the end is clamped rather than dropped.
    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "4-99"', read)).text).toBe('四\n五');
    // The open forms: a trailing dash runs to the end.
    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "4-"', read)).text).toBe(
      '四\n五',
    );
    // …and a leading dash starts at the top.
    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "-2"', read)).text).toBe('一');
    /*
     * A dash-less number is refused, not guessed at: Org does not read it as a
     * range either (it becomes a block name, and the whole file is copied in),
     * so the sentence says which spelling works (`ADR-0190`).
     */
    const dashless = await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "4"', read);
    expect(dashless.text).toBe('#+INCLUDE: "notes/a.org" :lines "4"');
    expect(dashless.parts[0]).toMatchObject({
      failure: expect.stringContaining(':lines "7-"'),
    });
    // `:lines "3-3"` asks for no lines at all, which Org answers with nothing.
    const empty = await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "3-3"', read);
    expect(empty.text).toBe('#+INCLUDE: "notes/a.org" :lines "3-3"');
    expect(empty.parts[0]).toMatchObject({ failure: expect.stringContaining('第 3–3 行') });
  });

  it('counts lines of the file as written, not of the note’s body', async () => {
    /*
     * A note's `#+TITLE:` is metadata to this application, but the numbers a
     * person reads in Emacs include it — so `:lines` counts the file, and the
     * header is dropped only when the range still starts at the top (`ADR-0190`).
     */
    const note = ['#+TITLE: 大纲', '', '* 一节', '正文', '* 二节', '更多'].join('\n');
    const { read } = files({ 'notes/a.org': note });

    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "3-5"', read)).text).toBe(
      '* 一节\n正文',
    );
    // Starting at the top keeps the header out of the quotation, as `ADR-0168` says.
    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org" :lines "1-7"', read)).text).toBe(
      '* 一节\n正文\n* 二节\n更多',
    );
  });

  it('brings a file in at the level the directive sits at', async () => {
    const note = ['#+TITLE: 大纲', '', '* 一节', '一节的话', '** 细节', '细节的话'].join('\n');
    const { read } = files({ 'notes/a.org': note });

    // Top of the document: the induced level is 1, so nothing moves.
    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org"', read)).text).toBe(
      '* 一节\n一节的话\n** 细节\n细节的话',
    );
    /*
     * Written under a headline, the file comes in one level deeper — Org's own
     * rule, measured: a level-1 headline under a level-1 headline becomes level 2.
     */
    expect(
      await (await resolveIncludes('* 宿主的一节\n#+INCLUDE: "notes/a.org"', read)).text,
    ).toBe('* 宿主的一节\n** 一节\n一节的话\n*** 细节\n细节的话');
  });

  it('shifts to `:minlevel`, explicit or implied', async () => {
    const note = ['#+TITLE: 大纲', '', '* 一节', '一节的话', '** 细节', '细节的话'].join('\n');
    const { read } = files({ 'notes/a.org': note });

    /*
     * Org's rule, from `ox.el` and measured on Emacs 31.1: the stars move by
     * `minlevel - min(levels)`, so `:minlevel 3` makes the smallest headline
     * level 3 and the deeper one 4. Content lines never move.
     */
    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org" :minlevel 3', read)).text).toBe(
      '*** 一节\n一节的话\n**** 细节\n细节的话',
    );
    // An explicit level wins over the one the directive sits at.
    expect(
      await (
        await resolveIncludes('* 宿主\n#+INCLUDE: "notes/a.org" :minlevel 1', read)
      ).text,
    ).toBe('* 宿主\n* 一节\n一节的话\n** 细节\n细节的话');
    // A file whose headlines are already deeper is pulled **up** the same way.
    const deep = ['#+TITLE: 深', '', '*** 很深', '很深的话'].join('\n');
    const deeper = files({ 'notes/deep.org': deep });
    expect(await (await resolveIncludes('#+INCLUDE: "notes/deep.org"', deeper.read)).text).toBe(
      '* 很深\n很深的话',
    );
  });

  it('takes one section, with or without its headline', async () => {
    const note = ['#+TITLE: 大纲', '', '* 线索', '线索的正文', '** 细节', '更细的话', '* 结论', '结论的话'].join(
      '\n',
    );
    const { read } = files({ 'notes/a.org': note });

    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org::* 线索"', read)).text).toBe(
      '* 线索\n线索的正文\n** 细节\n更细的话',
    );
    expect(
      (await resolveIncludes('#+INCLUDE: "notes/a.org::* 线索" :only-contents t', read)).text,
    ).toBe('线索的正文\n* 细节\n更细的话');
  });

  it('expands an include inside an included file', async () => {
    const { read } = files({
      'notes/a.org': '#+TITLE: A\n\nA 的话\n#+INCLUDE: "notes/b.org"',
      'notes/b.org': '#+TITLE: B\n\nB 的话',
    });

    expect(await (await resolveIncludes('#+INCLUDE: "notes/a.org"', read)).text).toBe('A 的话\nB 的话');
  });

  it('says why rather than leaving a hole', async () => {
    /*
     * Every refusal keeps the directive **in the text** — an export then writes
     * what the document says, and a reader is told which of the four things
     * happened instead of seeing an empty space where something should be.
     */
    const missing = await resolveIncludes('#+INCLUDE: "notes/gone.org"', files({}).read);
    expect(missing.parts[0]).toMatchObject({
      kind: 'include',
      failure: '工作区里没有这个文件。',
      text: '#+INCLUDE: "notes/gone.org"',
    });
    expect(missing.text).toBe('#+INCLUDE: "notes/gone.org"');

    const outside = await resolveIncludes('#+INCLUDE: "/etc/hosts"', files({}).read);
    expect(outside.parts[0]).toMatchObject({ failure: expect.stringContaining('不在工作区里') });

    const noSection = await resolveIncludes(
      '#+INCLUDE: "notes/a.org::* 没有的一节"',
      files({ 'notes/a.org': '#+TITLE: A\n\n* 有的一节' }).read,
    );
    expect(noSection.parts[0]).toMatchObject({ failure: expect.stringContaining('没有叫') });
  });

  it('refuses a loop at the point it would repeat', async () => {
    const { read } = files({
      'notes/a.org': '#+TITLE: A\n\nA\n#+INCLUDE: "notes/b.org"',
      'notes/b.org': '#+TITLE: B\n\nB\n#+INCLUDE: "notes/a.org"',
    });

    const resolved = await resolveIncludes('#+INCLUDE: "notes/a.org"', read);

    /*
     * The loop is refused one level down, and the sentence names the file that
     * came round again — **on the region the reader sees**, because a refusal
     * inside an included file is still this document's to own up to.
     */
    expect(resolved.parts[0]).toMatchObject({
      kind: 'include',
      source: 'notes/a.org',
      failure: '这里没有再展开：它又绕回「notes/a.org」。',
    });
    // The text keeps the directive it could not expand, so an export writes what
    // the document says, and it stops rather than reading the two files forever.
    expect(resolved.text).toContain('#+INCLUDE: "notes/a.org"');
  });

  it('refuses nesting past the limit', async () => {
    const chain: Record<string, string> = {};
    for (let index = 0; index < 8; index += 1) {
      chain[`notes/${index}.org`] = `#+TITLE: ${index}\n\n第 ${index} 份\n#+INCLUDE: "notes/${index + 1}.org"`;
    }
    chain['notes/8.org'] = '#+TITLE: 8\n\n最深的一份';

    const resolved = await resolveIncludes('#+INCLUDE: "notes/0.org"', files(chain).read);

    // The chain is followed to the limit and no further, and the reader is told
    // why it stopped there.
    expect(resolved.text).toContain('第 0 份');
    expect(resolved.text).not.toContain('最深的一份');
    expect(JSON.stringify(resolved.parts)).toContain('嵌套超过');
  });

});

/*
 * Org's `ind` rule, measured on Emacs 31.1 (`ADR-0206`): a passage keeps the
 * directive's own indentation **until the first headline**, and nothing after
 * that. These cases are the whole rule — the parity test against Emacs lives in
 * `include.org-parity.test.ts`, and this one runs everywhere.
 */
describe('indenting a passage the way Org indents it', () => {
  const files = (map: Record<string, string>) => ({
    read: async (path: string): Promise<string | null> => map[path] ?? null,
  });

  it('indents the lines before the first headline, and not after it', async () => {
    const source = ['先说话。', '', '* 一节', '标题下的文字。'].join('\n');
    const resolved = await resolveIncludes('   #+INCLUDE: "notes/x.org"', files({ 'notes/x.org': source }).read);

    // The blank line is indented too (Org inserts into every line above the
    // headline), and the headline itself is not: a headline in a margin is not
    // a headline.
    expect(resolved.text).toBe(['   先说话。', '   ', '* 一节', '标题下的文字。'].join('\n'));
  });

  it('does not touch a passage quoted from column 0', async () => {
    const source = ['先说话。', '', '* 一节', '标题下的文字。'].join('\n');
    const resolved = await resolveIncludes('#+INCLUDE: "notes/x.org"', files({ 'notes/x.org': source }).read);

    expect(resolved.text).toBe(['先说话。', '', '* 一节', '标题下的文字。'].join('\n'));
  });

  it('keeps a footnote definition in column 0', async () => {
    // A definition that starts anywhere else is not one, which is why Org
    // exempts it from the indentation it gives everything above a headline.
    const source = ['[fn:1] 脚注的定义。', '先说话。'].join('\n');
    const resolved = await resolveIncludes('  #+INCLUDE: "notes/x.org"', files({ 'notes/x.org': source }).read);

    expect(resolved.text).toBe(['[fn:1] 脚注的定义。', '  先说话。'].join('\n'));
  });

});

/*
 * A directive inside a verbatim block is that block's contents (`ADR-0207`).
 * Org's expander asks whether the line is a *keyword*, and inside a source,
 * example, export or verse block it is not (measured on Emacs 31.1); a quote or
 * a drawer is different, and expands.
 */
describe('a directive written inside a block', () => {
  const files = (map: Record<string, string>) => ({
    read: async (path: string): Promise<string | null> => map[path] ?? null,
  });

  for (const name of ['SRC', 'EXAMPLE', 'EXPORT', 'VERSE']) {
    it(`stays the text it is inside #+BEGIN_${name}`, async () => {
      const document = ['* Host', `#+BEGIN_${name}`, '#+INCLUDE: "notes/x.org"', `#+END_${name}`].join('\n');
      const read = files({ 'notes/x.org': '#+TITLE: x\n\n别处的文字。' }).read;

      const resolved = await resolveIncludes(document, read);

      expect(resolved.text).toBe(document);
      expect(resolved.parts.every((part) => part.kind === 'text')).toBe(true);
    });
  }

  it('is still a request inside #+BEGIN_QUOTE and inside a drawer', async () => {
    // The other half of the rule, and the reason it is a list of four names
    // rather than "any block": these contents *are* Org, so the line is a
    // keyword and Org expands it (measured).
    const read = files({ 'notes/x.org': '#+TITLE: x\n\n别处的文字。' }).read;

    const quoted = ['* Host', '#+BEGIN_QUOTE', '#+INCLUDE: "notes/x.org"', '#+END_QUOTE'].join('\n');
    expect(await resolveIncludes(quoted, read)).toMatchObject({
      text: expect.stringContaining('别处的文字。'),
    });

    const drawn = ['* Host', ':LOGBOOK:', '#+INCLUDE: "notes/x.org"', ':END:'].join('\n');
    expect(await resolveIncludes(drawn, read)).toMatchObject({
      text: expect.stringContaining('别处的文字。'),
    });
  });

  it('treats an unclosed verbatim block as running to the end of the document', async () => {
    // The same reading `documentBlocks` has: a block with no `#+END_` does not
    // silently stop being one halfway down the file.
    const document = ['#+BEGIN_SRC org', '#+INCLUDE: "notes/x.org"', '', '后面的行'].join('\n');
    const read = files({ 'notes/x.org': '别处的文字。' }).read;

    expect((await resolveIncludes(document, read)).text).toBe(document);
  });

});

/*
 * A byte file is not a passage (`ADR-0208`). Org inserts whatever the file
 * holds — an included PNG arrives as its own bytes — and this application says
 * so instead, because the picture has a spelling of its own in the text.
 */
describe('a file this application stores as bytes', () => {
  it('is refused by name, and is never even read', async () => {
    let reads = 0;
    const read = async (): Promise<string | null> => {
      reads += 1;
      return 'anything';
    };

    const resolved = await resolveInclude(
      {
        file: 'journal/attachments/shot.png',
        pointer: null,
        lines: null,
        minlevel: null,
        onlyContents: false,
        refusals: [],
      },
      '#+INCLUDE: "journal/attachments/shot.png"',
      read,
    );

    expect(resolved.failure).toContain('是一张图片，不是文字');
    expect(resolved.failure).toContain('[[file:journal/attachments/shot.png]]');
    // The line stays as it was written, and the file is not opened: a reader
    // that cannot be used should not be spent.
    expect(resolved.text).toBe('#+INCLUDE: "journal/attachments/shot.png"');
    expect(reads).toBe(0);
  });

  it('says what kind of thing a PDF or a recording is', async () => {
    const forPath = async (file: string): Promise<string | null> =>
      (
        await resolveInclude(
          { file, pointer: null, lines: null, minlevel: null, onlyContents: false, refusals: [] },
          `#+INCLUDE: "${file}"`,
          async () => null,
        )
      ).failure;

    expect(await forPath('notes/paper.pdf')).toContain('是一份 PDF');
    expect(await forPath('journal/attachments/voice.m4a')).toContain('是一段录音');
    expect(await forPath('journal/attachments/clip.mp4')).toContain('是一段视频');
  });

  it('refuses text with a NUL in it, whatever it is named', async () => {
    // The name does not say what a file is: bytes somebody renamed are still
    // bytes, and splicing them in would put replacement characters in a note.
    const resolved = await resolveInclude(
      { file: 'notes/x.org', pointer: null, lines: null, minlevel: null, onlyContents: false, refusals: [] },
      '#+INCLUDE: "notes/x.org"',
      async () => 'begin\u0000end',
    );

    expect(resolved.failure).toContain('不是文本');
  });
});
