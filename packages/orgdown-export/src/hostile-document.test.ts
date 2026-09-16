import { describe, expect, it } from 'vitest';
import { documentToHtml, documentToMarkdown, type ExportDocument } from './document-body.ts';
import { exportToHtml } from './html-document.ts';
import { exportToMarkdown } from './markdown.ts';
import { exportToDocx } from './docx.ts';
import { exportToEpub } from './epub.ts';
import type { ExportBundle } from './bundle.ts';

/**
 * What the renderers do with text that is not tidy (`ADR-0219`).
 *
 * A document is written by a person and sometimes pasted from somewhere worse,
 * so an exporter meets the same shapes the scanner does (`hostile-text.test.ts`
 * in `orgdown-core`) plus a few of its own: markup that must be **escaped rather
 * than obeyed**, a table with 500 columns, a single 300,000-character line, bytes
 * that are not text at all. The list here is deliberately not the core list —
 * that one is about directives and blocks, this one is about what a renderer does
 * with the text it is handed — and the two together are the whole path from a
 * file to a download.
 *
 * Two failures matter and both are asked of every shape: nothing throws (an
 * export that dies halfway is a download that never comes), and the HTML never
 * carries the author's markup as markup. The second is not politeness: an
 * exported page is opened by whoever the file was sent to, so `<script>` in a
 * note must arrive as characters, and a `javascript:` link must arrive as text.
 */
const HOSTILE: ReadonlyArray<readonly [string, string]> = [
  ['空文档', ''],
  ['只有换行', '\n'],
  ['CRLF', '* 一\r\n正文\r\n'],
  ['字节序标记', '\uFEFF* 一\n正文\n'],
  ['没闭合的代码块', '#+BEGIN_SRC js\nconst a = 1;\n'],
  ['没闭合的引用块', '#+BEGIN_QUOTE\n引用\n'],
  ['没分隔行的表格', '| 甲 | 乙\n'],
  ['500 列的表格', `|${Array.from({ length: 500 }, (_, column) => ` c${column} `).join('|')}|\n`],
  ['500 层标题', Array.from({ length: 500 }, (_, level) => `${'*'.repeat(level + 1)} 第 ${level} 层`).join('\n')],
  ['5000 个列表项', Array.from({ length: 5000 }, (_, item) => `- 第 ${item} 条`).join('\n')],
  ['30 万字的行', `* 一\n${'字'.repeat(300_000)}\n`],
  ['NUL 字节', '* 一\n\u0000\u0001\u0002\n'],
  ['半个代理对', '* \uD800 半个字\n'],
  ['要转义的标记', '<script>alert(1)</script> 与 & 号，还有 <img src=x onerror=y>'],
  ['危险地址', '[[javascript:alert(2)][点我]] 与 [[https://ok.example/][好的]]'],
  ['没写完的链接', '看 [[https://example.com/a 那里\n'],
];

/** One document, as a page hands it to an exporter. */
const documentOf = (title: string, body: string): ExportDocument => ({ title, body, headingOffset: 1 });

/** The timeline's bundle shape, with the same text in one entry and one note. */
const bundleOf = (body: string): ExportBundle => ({
  entries: [{ day: '2026-09-17', content: body }],
  notes: [{ title: '一篇', body }],
});

describe('hostile documents', () => {
  it('renders as Markdown and HTML without throwing', () => {
    for (const [what, text] of HOSTILE) {
      const document = documentOf('标题', text);
      expect(() => documentToMarkdown(document), what).not.toThrow();
      expect(() => documentToHtml(document), what).not.toThrow();
      expect(documentToMarkdown(document).length, what).toBeGreaterThan(0);
      expect(documentToHtml(document).length, what).toBeGreaterThan(0);
    }
  });

  it('renders a timeline bundle without throwing', () => {
    for (const [what, text] of HOSTILE) {
      const bundle = bundleOf(text);
      expect(() => exportToMarkdown(bundle, '标题'), what).not.toThrow();
      expect(() => exportToHtml(bundle, '标题'), what).not.toThrow();
    }
  });

  it('writes Word and EPUB bytes without throwing', async () => {
    for (const [what, text] of HOSTILE) {
      const document = documentOf('标题', text);
      const docx = await exportToDocx(document).catch((cause: unknown) => cause);
      expect(docx, what).toBeInstanceOf(Uint8Array);
      expect((docx as Uint8Array).length, what).toBeGreaterThan(0);

      const epub = await exportToEpub(document).catch((cause: unknown) => cause);
      expect(epub, what).toBeInstanceOf(Uint8Array);
      expect((epub as Uint8Array).length, what).toBeGreaterThan(0);
    }
  });

  it('carries the author markup as characters, never as markup', () => {
    const body = '<script>alert(1)</script> 与 & 号';
    const document = documentOf('标题', body);

    for (const html of [documentToHtml(document), exportToHtml(bundleOf(body), '标题')]) {
      expect(html).not.toContain('<script>alert(1)');
      expect(html).toContain('&lt;script&gt;');
      expect(html).toContain('&amp;');
    }
  });

  it('leaves a dangerous address as text rather than a live link', () => {
    const body = '[[javascript:alert(2)][点我]] 与 [[https://ok.example/][好的]]';
    const html = documentToHtml(documentOf('标题', body));

    expect(html).not.toMatch(/href="javascript:/iu);
    expect(html).toContain('https://ok.example/');
  });
});
