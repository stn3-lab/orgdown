import { describe, expect, it } from 'vitest';
import { markdownToOrg } from './markdown';

/** The body a one-file note ends up with, title aside. */
const bodyOf = (markdown: string): string => markdownToOrg(markdown).body;

describe('bringing a Markdown note over', () => {
  it('turns the first level-one heading into the title', () => {
    const note = markdownToOrg('# 间隔重复\n\n忘记不是失败。\n');

    // A note's name is its `#+TITLE:` here, and in Markdown it is usually the
    // first heading — writing it twice would be a heading nobody wanted.
    expect(note.title).toBe('间隔重复');
    expect(note.body).toBe('忘记不是失败。');
  });

  it('keeps a heading that is not the first thing in the file', () => {
    const note = markdownToOrg('前言\n\n# 一节\n\n正文\n');

    expect(note.title).toBe('');
    expect(note.body).toBe('前言\n\n* 一节\n\n正文');
  });

  it('reads a file that is nothing but a heading, and stops', () => {
    /*
     * A one-line Markdown file is a whole note: the heading becomes the title
     * and there is no body. This used to **hang forever** — the loop that skips
     * the blank lines after a promoted title asked an empty array for its first
     * blank line, got `undefined`, which reads as blank, and shifted an empty
     * array for as long as the tab stayed open. Found while writing `ADR-0163`'s
     * tests; a browser does not come back from this.
     */
    expect(markdownToOrg('# 标题\n')).toEqual({ title: '标题', body: '', kept: [] });
    // The same file with the blank lines an editor leaves behind.
    expect(markdownToOrg('# 标题\n\n\n')).toEqual({ title: '标题', body: '', kept: [] });
  });

  it('maps the headings, and the underlines Markdown also allows', () => {
    expect(bodyOf('## 二级\n\n### 三级\n')).toBe('** 二级\n\n*** 三级');
    // The first of them is the note's title, the way a level-one heading is.
    const setext = markdownToOrg('一级\n===\n\n二级\n---\n');
    expect(setext.title).toBe('一级');
    expect(setext.body).toBe('** 二级');
  });

  it('maps emphasis, code and strikethrough to the markers Org uses', () => {
    expect(bodyOf('a **bold** b _italic_ c ~~struck~~ d `code`')).toBe(
      'a *bold* b /italic/ c +struck+ d ~code~',
    );
    // A code span's contents are not Markdown, so they are not mapped.
    expect(bodyOf('`**not bold**`')).toBe('~**not bold**~');
  });

  it('maps links to references, and says that an image file is not copied', () => {
    const note = markdownToOrg('见 [那一篇](https://example.com) 和 ![图](./a.png)\n');

    expect(note.body).toBe('见 [[https://example.com][那一篇]] 和 [[./a.png][图]]');
    expect(note.kept).toEqual([
      { line: 0, reason: 'image', text: '![图](./a.png)' },
    ]);
  });

  it('maps a fenced block, and leaves its contents alone', () => {
    const markdown = ['```emacs-lisp', '(setq x "**not bold**")', '```', ''].join('\n');

    expect(bodyOf(markdown)).toBe('#+BEGIN_SRC emacs-lisp\n(setq x "**not bold**")\n#+END_SRC');
  });

  it('maps a quote to a quote block', () => {
    expect(bodyOf('> 一句话\n> 又一句\n')).toBe('#+BEGIN_QUOTE\n一句话\n又一句\n#+END_QUOTE');
  });

  it('maps lists, tasks and ordered items', () => {
    expect(bodyOf('- 第一\n* 第二\n+ 第三\n')).toBe('- 第一\n- 第二\n- 第三');
    expect(bodyOf('- [ ] 没做\n- [x] 做了\n')).toBe('- [ ] 没做\n- [X] 做了');
    expect(bodyOf('1. 一\n2) 二\n')).toBe('1. 一\n2. 二');
    // Indentation is how Markdown says "inside", and Org reads it the same way.
    expect(bodyOf('- 外层\n  - 内层\n')).toBe('- 外层\n  - 内层');
  });

  it('maps a table, including its rule row', () => {
    const markdown = ['| 间隔 | 用在什么上 |', '| --- | --- |', '| 一天 | 当天 |', ''].join('\n');

    expect(bodyOf(markdown)).toBe('| 间隔 | 用在什么上 |\n|---+---|\n| 一天 | 当天 |');
  });

  it('maps a horizontal rule, and does not mistake it for a heading', () => {
    expect(bodyOf('一段话\n\n---\n\n又一段\n')).toBe('一段话\n\n-----\n\n又一段');
  });

  it('maps footnotes', () => {
    expect(bodyOf('一句话[^1]\n\n[^1]: 注解\n')).toBe('一句话[fn:1]\n\n[fn:1] 注解');
  });

  it('turns front matter into keywords, and takes its title', () => {
    const markdown = ['---', 'title: 我的笔记', 'tags: [a, b]', '---', '', '正文', ''].join('\n');
    const note = markdownToOrg(markdown);

    expect(note.title).toBe('我的笔记');
    expect(note.body).toBe('#+TAGS: [a, b]\n\n正文');
  });

  it('keeps an HTML tag as text, and says so', () => {
    const note = markdownToOrg('<div class="x">\n一段话\n</div>\n');

    // We do not parse HTML. Keeping the line and reporting it is the honest
    // version of "we could not read this" — silently dropping it would lose
    // somebody's file.
    expect(note.body).toContain('<div class="x">');
    expect(note.kept.filter((entry) => entry.reason === 'html')).toHaveLength(2);
  });

  it('leaves a file it cannot see anything special in alone', () => {
    // The common case: prose with no markup is already Org.
    expect(bodyOf('一句话。\n\n又一句话。\n')).toBe('一句话。\n\n又一句话。');
    expect(markdownToOrg('').body).toBe('');
    expect(markdownToOrg('').title).toBe('');
  });
});
