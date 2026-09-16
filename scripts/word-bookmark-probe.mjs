#!/usr/bin/env node
/**
 * A row in a Word export lands on the element it names (`F-OI-001`, `ADR-0200`).
 *
 * `ADR-0155` gave every heading a Word bookmark so the table of contents could
 * be links; `ADR-0198` added the two other lists Org knows (`#+TOC: tables`,
 * `#+TOC: listings`) and had to write their rows as **plain text**, because the
 * elements they name — a table, a source block — carried no bookmark on any
 * paragraph.
 *
 * The probe writes a note with a named captioned table, a named captioned source
 * block and both lists, exports it as Word, and reads the package: each row must
 * be a real `w:hyperlink w:anchor` and each element must carry the bookmark that
 * link names. Then, when LibreOffice is installed, it converts the file and reads
 * the HTML LibreOffice produced — a word processor has to resolve the anchor,
 * not just the file being well-formed.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/word-bookmark-probe.mjs --seed demo
 * ```
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openPage } from './lib/browser.mjs';
import { entriesOf } from './lib/zip-entries.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The note the two lists are written in. */
const NOTE = '有清单的一篇';

/** The document, as a person would type it. */
const ORG = [
  '#+TOC: tables',
  '',
  '#+TOC: listings',
  '',
  '#+NAME: 那句话',
  '每次想起来都在加固那条路径。',
  '',
  '引用它：[[那句话][见那句]]，短一点：((那句话))。',
  '',
  '#+NAME: 训练',
  '#+CAPTION: 训练记录',
  '| 项目 | 分钟 |',
  '|------+------|',
  '| 深蹲 | 20   |',
  '',
  '#+CAPTION: 没有名字的表',
  '| a | b |',
  '|---+---|',
  '| 1 | 2 |',
  '',
  '#+NAME: 例子',
  '#+CAPTION: 一段代码',
  '#+BEGIN_SRC js',
  'const a = 1;',
  '#+END_SRC',
];

/** Where a word processor lives when this machine has one. */
const SOFFICE = [
  'soffice',
  '/usr/bin/soffice',
  '/Applications/LibreOffice.app/Contents/MacOS/soffice',
  '/Users/san/.cache/codex-runtimes/codex-primary-runtime/dependencies/bin/override/soffice',
].find((candidate) => candidate === 'soffice' || existsSync(candidate));

/**
 * Converts a Word file with a word processor and reads the HTML it wrote.
 *
 * LibreOffice resolves a `w:hyperlink w:anchor` into an `href="#…"` and writes
 * each bookmark as `<a name="…">`, which is what makes it an independent answer
 * to "does this link land anywhere".
 *
 * @param document - The `.docx` bytes.
 * @returns The converted HTML, or a sentence saying the check was skipped.
 */
const readWithAWordProcessor = (document) => {
  if (SOFFICE === undefined) {
    return '没有找到 LibreOffice，跳过这一步（装一个就能顺带验）';
  }
  const source = join(tmpdir(), 'orgdown-word-bookmarks.docx');
  const out = join(tmpdir(), 'orgdown-word-out');
  writeFileSync(source, document);
  try {
    execFileSync(SOFFICE, ['--headless', '--convert-to', 'html', '--outdir', out, source], {
      stdio: 'ignore',
    });
    return readFileSync(join(out, 'orgdown-word-bookmarks.html'), 'utf8');
  } catch (cause) {
    return `LibreOffice 没能读它：${String(cause)}`;
  }
};

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const title = page.getByLabel('新笔记标题');
  await title.fill(NOTE);
  await title.press('Enter');
  await page.waitForURL(/\/notes\/[^/]+$/u, { timeout: 30000 });

  /* The caret goes down by coordinates: the editor swaps its DOM while loading. */
  const editor = page.locator('.cm-content');
  let box = null;
  for (let attempt = 0; attempt < 40 && box === null; attempt += 1) {
    await page.waitForTimeout(250);
    box = await editor.boundingBox({ timeout: 1000 }).catch(() => null);
  }
  if (box === null) {
    throw new Error('笔记页没有能落光标的地方');
  }
  await page.mouse.click(box.x + box.width / 2, box.y + 12);
  await page.keyboard.insertText(ORG[0]);
  for (const line of ORG.slice(1)) {
    await page.keyboard.press('Enter');
    if (line !== '') {
      await page.keyboard.insertText(line);
    }
  }
  await page.waitForTimeout(500);
  await page.keyboard.press('Meta+Enter');
  await page.waitForTimeout(1200);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出笔记' }).click();
      await page.getByRole('menuitem', { name: '整篇（Word）' }).click();
    })(),
  ]);
  const bytes = new Uint8Array(readFileSync(await download.path()));
  const document = new TextDecoder().decode(entriesOf(bytes).get('word/document.xml'));

  /** A row that is a link, and the bookmark that link names. */
  const linked = (row, anchor) => {
    const link = new RegExp(`<w:hyperlink w:anchor="${anchor}">[\\s\\S]+?${row}<\\/w:t>`, 'u');
    const place = new RegExp(`<w:bookmarkStart w:id="[^"]*" w:name="${anchor}"\\/>`, 'u');
    if (!link.test(document)) {
      throw new Error(`「${row}」不是一条链接：\n${document.slice(document.indexOf('表格') - 200, document.indexOf('表格') + 900)}`);
    }
    if (!place.test(document)) {
      throw new Error(`「${anchor}」没有书签，链接落不到任何地方`);
    }
  };
  linked('表格 1: 训练记录', '_训练');
  linked('代码 1: 一段代码', '_例子');
  /* A reference to a name this document declared is a link to it (`ADR-0203`). */
  if (!document.includes('<w:hyperlink w:anchor="_那句话">')) {
    throw new Error('引用了具名块的那两处没有变成本文档内的链接');
  }
  /* The captioned table with no name keeps its row and gets no link. */
  if (document.includes('w:anchor="_没有名字的表"')) {
    throw new Error('没有名字的表不该有一条指向它的链接');
  }
  console.log(`${download.suggestedFilename()}：两条清单的行都是链接，「表格 1: 训练记录」落到「_训练」`);

  const html = readWithAWordProcessor(bytes);
  if (html.startsWith('没有找到') || html.startsWith('LibreOffice 没能')) {
    console.log(html);
  } else {
    const resolved = (anchor, href) =>
      html.includes(`name="${anchor}"`) && html.includes(`href="#${href}"`);
    if (
      !resolved('_训练', '_训练') ||
      !resolved('_例子', '_例子') ||
      !resolved('_那句话', '_那句话')
    ) {
      throw new Error(`文字处理软件没有把它们读成链接：\n${html.slice(0, 2000)}`);
    }
    console.log(
      'LibreOffice 读成了真的锚点与 "#_训练" / "#_例子" / "#_那句话" 三条内部链接',
    );
  }
} finally {
  await browser.close();
}
