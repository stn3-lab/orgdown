import { describe, expect, it } from 'vitest';
import type { ExportBundle, ExportedEntry, ExportedNote } from './bundle';
import { exportToMarkdown } from './markdown';

/** Builds an entry fixture. */
const refOf = (day: string, content: string): ExportedEntry => ({ day, content });

/** Builds a note fixture. */
const noteOf = (title: string, body: string): ExportedNote => ({ title, body });

/**
 * Builds a bundle of journal entries.
 * @param contents - One entry per block of lines.
 * @returns The export bundle.
 */
const bundleOf = (contents: readonly (readonly string[])[]): ExportBundle => ({
  entries: contents.map((lines) => refOf('2026-09-07', lines.join('\n'))),
  notes: [],
});

/**
 * One entry's content, as lines.
 * @param lines - Entry lines.
 * @returns The lines, ready for {@link bundleOf}.
 */
const entryOf = (lines: readonly string[]): readonly string[] => lines;

describe('exportToMarkdown', () => {
  it('writes a table the way Markdown renders tables', () => {
    const markdown = exportToMarkdown(
      bundleOf([entryOf(['| Name  | Score |', '|-------+------:|', '| Alice |    95 |'])]),
      '周报',
    );

    // The rows are the user's own text, only indented; the rule is the one line
    // Org and Markdown spell differently.
    expect(markdown).toContain('- | Name  | Score |');
    expect(markdown).toContain('  | --- | ---: |');
    expect(markdown).toContain('  | Alice |    95 |');
    expect(markdown).not.toContain('-------+------:');
  });

  it('keeps a table caption, above the table it describes', () => {
    const markdown = exportToMarkdown(
      bundleOf([
        entryOf(['#+CAPTION: 本学期成绩', '| 名字 | 分数 |', '|-----+-----|', '| 张三 | 95 |']),
      ]),
      '周报',
    );

    // Markdown has no captions, so it stays a line — in the place a browser
    // would draw one.
    expect(markdown).toContain('本学期成绩');
    expect(markdown.indexOf('本学期成绩')).toBeLessThan(markdown.indexOf('| 名字 | 分数 |'));
  });

  it('escapes a file keyword rather than letting Markdown read it as a heading', () => {
    /*
     * `ADR-0169`: a file keyword starts with `#`, which Markdown reads as a
     * level-one heading — so a line *about* the document would arrive as a title.
     * An `#+INCLUDE:` that survived conversion is the one that means content (it
     * could not be expanded), and every other keyword is metadata; both stay the
     * line the user wrote.
     */
    const markdown = exportToMarkdown(
      bundleOf([
        entryOf([
          '#+INCLUDE: "notes/gone.org"',
          '',
          '#+ATTR_HTML: :width 100',
        ]),
      ]),
      '周报',
    );

    expect(markdown).toContain('\\#+INCLUDE: "notes/gone.org"');
    expect(markdown).toContain('\\#+ATTR_HTML: :width 100');
    expect(markdown).not.toMatch(/^#\+/mu);
  });

  it('does not rewrite a table inside a source block', () => {
    const markdown = exportToMarkdown(
      bundleOf([
        entryOf(['#+begin_src org', '| a | b |', '|--+--|', '#+end_src']),
      ]),
      '周报',
    );

    // That text is code, and code is not Org.
    expect(markdown).toContain('  |--+--|');
  });

  it('turns a footnote reference into one Markdown can resolve', () => {
    const markdown = exportToMarkdown(
      bundleOf([entryOf(['A sentence[fn:1].', '', '[fn:1] What it means.'])]),
      '周报',
    );

    expect(markdown).toContain('- A sentence[^1].');
    expect(markdown).toContain('  [^1]: What it means.');
    expect(markdown).not.toContain('[fn:');
  });

  it('gives a definition written where it is cited its own label', () => {
    const markdown = exportToMarkdown(
      bundleOf([entryOf(['An inline note[fn:: written here].'])]),
      '周报',
    );

    expect(markdown).toContain('An inline note[^note1].');
    expect(markdown).toContain('  [^note1]: written here');
  });

  it('groups entries by day under their own heading', () => {
    const markdown = exportToMarkdown(
      {
        entries: [refOf('2026-09-08', '第二天的想法'), refOf('2026-09-07', '第一天的想法')],
        notes: [],
      },
      '一周回顾',
    );

    expect(markdown).toBe(
      [
        '# 一周回顾',
        '',
        '## 2026年9月8日 周二',
        '',
        '- 第二天的想法',
        '',
        '## 2026年9月7日 周一',
        '',
        '- 第一天的想法',
        '',
      ].join('\n'),
    );
  });

  it('keeps multi-line entries inside their list item', () => {
    const markdown = exportToMarkdown(
      { entries: [refOf('2026-09-07', '买燕麦奶\n- semi skimmed\n\n顺便买咖啡')], notes: [] },
      'Journal',
    );

    expect(markdown).toContain('- 买燕麦奶\n  - semi skimmed\n\n  顺便买咖啡');
  });

  it('renders an empty journal without trailing blanks', () => {
    expect(exportToMarkdown({ entries: [], notes: [] }, 'Journal')).toBe('# Journal\n');
  });

  it('writes a matched note as its own section', () => {
    const markdown = exportToMarkdown(
      {
        entries: [refOf('2026-09-07', '关于间隔重复的一条')],
        notes: [noteOf('Reading notes', '间隔重复比临时抱佛脚更有效')],
      },
      '搜索：间隔重复',
    );

    // The screen showed an entry and a note; the file has to contain both, or the
    // export is quietly smaller than what the user curated.
    expect(markdown).toContain('- 关于间隔重复的一条');
    expect(markdown).toContain('## Reading notes\n\n间隔重复比临时抱佛脚更有效');
  });

  it('writes a note with an empty body as just its heading', () => {
    expect(exportToMarkdown({ entries: [], notes: [noteOf('Empty', '')] }, 'Notes')).toBe(
      '# Notes\n\n## Empty\n',
    );
  });

  it('turns headlines into headings instead of leaving them as bullets', () => {
    /*
     * `* Standup` is a heading in Org and a *bullet* in Markdown. Copying it
     * across loses the outline and tells the reader something false, so the
     * asterisks become hashes and the level follows the document's own title.
     */
    const markdown = exportToMarkdown(
      {
        entries: [],
        notes: [noteOf('Reading notes', '* Summary\n  it works\n** Detail\n  because')],
      },
      'Notes',
    );

    expect(markdown).toContain('### Summary\n  it works\n#### Detail\n  because');
  });

  it('keeps what a headline carries besides its title', () => {
    const markdown = exportToMarkdown(
      { entries: [], notes: [noteOf('Plan', '* TODO [#A] Ship it :work:')] },
      'Notes',
    );

    expect(markdown).toContain('### TODO [#A] Ship it :work:');
  });

  it('does not rewrite a star inside a source block', () => {
    const markdown = exportToMarkdown(
      { entries: [], notes: [noteOf('Code', '#+begin_src lisp\n* not a heading\n#+end_src')] },
      'Notes',
    );

    expect(markdown).toContain('* not a heading');
  });

  describe('named blocks (ADR-0018)', () => {
    it('turns a name into an anchor rather than a level-one heading', () => {
      const markdown = exportToMarkdown(
        {
          entries: [],
          notes: [
            noteOf('Blocks', [
              '#+NAME: 间隔的那句话',
              '每次想起来都在加固那条路径。',
              '',
              '见 ((间隔的那句话))。',
            ].join('\n')),
          ],
        },
        'Notes',
      );

      // Copied verbatim, `#+NAME:` starts with `#`, which Markdown reads as a
      // heading — the name would arrive as a giant title.
      expect(markdown).toContain('<a id="间隔的那句话"></a>');
      expect(markdown).not.toContain('#+NAME');
      expect(markdown).toContain('[间隔的那句话](#间隔的那句话)');
    });

    it('leaves a name from outside what is exported as the words it was', () => {
      const markdown = exportToMarkdown(
        { entries: [], notes: [noteOf('Elsewhere', '见 ((别的笔记里的块))。')] },
        'Notes',
      );

      expect(markdown).toContain('见 别的笔记里的块。');
      expect(markdown).not.toContain('](#别的笔记里的块)');
    });
  });

  /*
   * `#+TOC:` (`ADR-0155`): a document that asks for a contents list gets one, and
   * the headings it lists carry the ids its rows point at — because Markdown
   * leaves that decision to whichever renderer reads the file.
   */
  describe('#+TOC:', () => {
    const body = (line: string) =>
      exportToMarkdown(
        { entries: [], notes: [noteOf('书', `${line}\n\n* 一\n\n** 二\n\n*** 三\n`)] },
        'Notes',
      );

    it('writes a nested list of links where the keyword stands', () => {
      const markdown = body('#+TOC: 3');

      expect(markdown).toContain('### 目录');
      expect(markdown).toContain('- [一](#一)');
      expect(markdown).toContain('  - [二](#二)');
      expect(markdown).toContain('    - [三](#三)');
    });

    it('writes the anchors it links to', () => {
      const markdown = body('#+TOC: 2');

      expect(markdown).toContain('<a id="一"></a>');
      expect(markdown).toContain('<a id="二"></a>');
      // A heading the list does not name is left exactly as it was.
      expect(markdown).not.toContain('<a id="三"></a>');
      expect(markdown).toContain('#### 三');
    });

    it('changes nothing at all when no list was asked for', () => {
      const markdown = exportToMarkdown(
        { entries: [], notes: [noteOf('书', '* 一\n\n** 二\n')] },
        'Notes',
      );

      expect(markdown).not.toContain('<a id=');
      expect(markdown).not.toContain('目录');
    });

    it('lists the captioned tables, linking to the names they carry', () => {
      const markdown = exportToMarkdown(
        {
          entries: [],
          notes: [
            noteOf(
              '书',
              [
                '#+TOC: tables',
                '',
                '#+NAME: 训练',
                '#+CAPTION: 训练记录',
                '| a |',
                '',
                '#+CAPTION: 没有名字的一张',
                '| b |',
              ].join('\n'),
            ),
          ],
        },
        'Notes',
      );

      expect(markdown).toContain('### 表格');
      expect(markdown).toContain('- [表格 1: 训练记录](#训练)');
      // No `#+NAME:`, so there is no anchor to link to — the row is just a row.
      expect(markdown).toContain('- 表格 2: 没有名字的一张');
      expect(markdown).not.toContain('目录');
    });

    it('does not guess at a list Org has no word for', () => {
      const markdown = body('#+TOC: figures');

      expect(markdown).not.toContain('表格');
      expect(markdown).toContain('### 一');
    });

    it('says nothing when nothing carries a caption', () => {
      const markdown = body('#+TOC: tables');

      expect(markdown).not.toContain('表格');
      expect(markdown).toContain('### 一');
    });
  });
});
