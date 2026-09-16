import { describe, expect, it } from 'vitest';
import { resolveIncludes, splitDocument } from './include.ts';

/**
 * Hostile text does not break the scanner or the expander (`ADR-0219`).
 *
 * These two are what every writing surface stands on: `splitDocument` decides
 * where a directive starts and ends, and `resolveIncludes` reads another file
 * into this one. Both read text a person wrote — or pasted, or imported, or
 * copied out of a program that was having a bad day — so the shapes below are the
 * ones that arrive in practice rather than the ones a document is supposed to
 * have: a byte-order mark, CRLF, a directive with nothing after it, an unclosed
 * block, a table with no rule, a link with no end, a 300,000-character line, NUL
 * bytes, half a surrogate pair, 500 nested headings, and a file that includes
 * itself.
 *
 * Two things are asked of each: it must **finish** (a hang is the one failure a
 * reader cannot escape — `ADR-0163` was found this way, a one-line Markdown file
 * that froze the tab) and it must **not throw**. A document the application opens
 * badly is a bad day; a document it refuses to open is lost writing.
 */
const HOSTILE: ReadonlyArray<readonly [string, string]> = [
  ['空文档', ''],
  ['只有换行', '\n'],
  ['CRLF', '#+TITLE: x\r\n* 一\r\n正文\r\n'],
  ['字节序标记', '\uFEFF#+TITLE: x\n* 一\n正文\n'],
  ['没有参数的指令', '#+INCLUDE:\n'],
  ['空路径的指令', '#+INCLUDE: ""\n'],
  ['引用自己', '#+INCLUDE: "notes/self.org"::* x\n'],
  ['没闭合的代码块', '#+BEGIN_SRC js\nconst a = 1;\n'],
  ['没闭合的引用块', '#+BEGIN_QUOTE\n引用\n'],
  ['没分隔行的表格', '| 甲 | 乙\n'],
  ['没写完的链接', '看 [[https://example.com/a 那里\n'],
  ['没写完的块引用', '见 ((没有结尾\n'],
  ['名字里带标点', '#+NAME: 名字 )(][\n* 甲\n'],
  ['500 层标题', Array.from({ length: 500 }, (_, level) => `${'*'.repeat(level + 1)} 第 ${level} 层`).join('\n')],
  ['500 列的表格', `|${Array.from({ length: 500 }, (_, column) => ` c${column} `).join('|')}|\n`],
  ['5000 个列表项', Array.from({ length: 5000 }, (_, item) => `- 第 ${item} 条`).join('\n')],
  ['30 万字的行', `* 一\n${'字'.repeat(300_000)}\n`],
  ['NUL 字节', '#+TITLE: x\n* 一\n\u0000\u0001\u0002\n'],
  ['半个代理对', '* \uD800 半个字\n'],
  ['不像数字的编号', '#+TOC: tables 99\n| 甲 |\n'],
  ['没有地址的封面', '#+COVER:\n'],
  ['不像日期的重看日', '#+REVIEW: 不是日期\n'],
  ['只有逗号的别名', '#+ALIASES: ,\n'],
  ['不像时间的计时行', 'CLOCK: [不是时间]\n'],
  ['不像日期的计划行', 'SCHEDULED: <aaaa>\n'],
];

describe('hostile text', () => {
  it('is split without throwing, and only the directive lines come out', () => {
    for (const [what, text] of HOSTILE) {
      expect(() => splitDocument(text), what).not.toThrow();

      /*
       * The scanner's own promise: the text it hands back is the document minus
       * the directives, which are a slice of their own (`text` is `undefined`
       * for them — they are the caller's to draw or to expand). Counting lines
       * is what makes that checkable: the body is shorter than the document by
       * exactly the number of directive slices and by nothing else.
       */
      const parts = splitDocument(text);
      const pieces: string[] = [];
      for (const part of parts) {
        if (part.kind === 'text') {
          pieces.push(part.text);
        }
      }
      const body = pieces.join('\n');

      /*
       * A `#+INCLUDE:` with nothing after it is **not** a directive this
       * application acts on, so it stays text rather than disappearing — the
       * same rule the reader gets for any line it cannot parse.
       */
      if (!/^#\+INCLUDE:/mu.test(text)) {
        // Nothing to take out: the scanner hands the document back unchanged.
        expect(body, what).toBe(text);
      } else {
        // Something was taken out, and it is exactly the directive slices.
        expect(text.split('\n').length - body.split('\n').length, what).toBe(parts.length - pieces.length);
      }
      if (/^#\+INCLUDE:[ \t]*$/mu.test(text)) {
        expect(body, what).toContain('#+INCLUDE:');
      }
    }
  });

  it('reads a passage into a document without throwing, for every shape', async () => {
    const passage =
      '#+TITLE: 另一篇\n\n* 一节\n  被引来的文字\n\n** 更深的一节\n  更多字\n';
    for (const [what, text] of HOSTILE) {
      const read = async (path: string): Promise<string | null> =>
        path === 'notes/passage.org' ? passage : null;
      const resolved = await resolveIncludes(text, read);
      expect(typeof resolved.text, what).toBe('string');
    }
  });

  it('stops when a file includes itself, and keeps the repeated directive as text', async () => {
    const files: Readonly<Record<string, string>> = {
      'notes/a.org': '#+INCLUDE: "notes/b.org"\n甲',
      'notes/b.org': '#+INCLUDE: "notes/a.org"\n乙',
    };
    const read = async (path: string): Promise<string | null> => files[path] ?? null;

    const resolved = await resolveIncludes('#+INCLUDE: "notes/a.org"\n看', read);

    // Both files arrived exactly once, and the directive that would have gone
    // round again is left standing rather than followed (`ADR-0168`'s guard).
    expect(resolved.text).toBe('#+INCLUDE: "notes/a.org"\n乙\n甲\n看');
  });

  it('stops at the depth limit', async () => {
    const files: Record<string, string> = {};
    for (let level = 1; level <= 7; level += 1) {
      files[`notes/${level}.org`] =
        level < 7 ? `#+INCLUDE: "notes/${level + 1}.org"\n第${level}层` : `第${level}层`;
    }
    const read = async (path: string): Promise<string | null> => files[path] ?? null;

    const resolved = await resolveIncludes('#+INCLUDE: "notes/1.org"\n起点', read);

    // Four levels below the directive, which is the limit `ADR-0168` decided;
    // the fifth is named rather than opened.
    expect(resolved.text).toBe('#+INCLUDE: "notes/5.org"\n第4层\n第3层\n第2层\n第1层\n起点');
  });
});
