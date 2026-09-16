#!/usr/bin/env node
/**
 * A document can ask for a list of its tables and code blocks (`F-OI-001`,
 * `ADR-0198`).
 *
 * `#+TOC:` has meant "a contents list of my sections" since `ADR-0155`, and Org
 * has always had two more words for it: `#+TOC: tables` and `#+TOC: listings`.
 * A document that wrote them got nothing at all — the keyword was dropped with
 * the other metadata, and the reader had no way to tell a missing list from one
 * the application never built.
 *
 * The probe writes a real note in a real browser and exports it as HTML, then
 * reads the file that came out: the two lists must be there, the rows must be
 * numbered the way Org numbers them, a row must link to the table's own name,
 * and a table with no caption must not be in the list at all. Export is where a
 * list becomes something a reader sees.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/toc-tables-probe.mjs --seed demo
 * ```
 */

import { readFileSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The note the lists are written in. */
const NOTE = '表格与清单';

/**
 * The document, as a person would type it.
 *
 * A named and captioned table (which is what a list row can link to), a
 * captioned table with no name (numbered, and listed without a link — the case
 * Org also leaves unlinked), a named table with no caption (not numbered, not
 * listed), and a named and captioned source block.
 */
const ORG = [
  '#+TOC: tables',
  '',
  '#+TOC: listings',
  '',
  '#+NAME: 只有名字的表',
  '| 谁 | 多久 |',
  '|----+------|',
  '| 甲 | 10   |',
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

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);

  const title = page.getByLabel('新笔记标题');
  await title.fill(NOTE);
  await title.press('Enter');
  await page.waitForURL(/\/notes\/[^/]+$/u, { timeout: 30000 });

  /*
   * The editor keeps swapping its DOM while the note loads, so the caret goes
   * down by coordinates (the reason `scripts/template-blanks-probe.mjs` and
   * `scripts/book-pictures-probe.mjs` do the same), and the document is typed
   * line by line so nothing about a paste is being measured.
   */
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

  const typed = await editor.innerText();
  if (!typed.includes('#+TOC: tables')) {
    throw new Error(`正文没有写进去：\n${typed}`);
  }

  /* The export reads the saved note, so save before asking for the file. */
  await page.keyboard.press('Meta+Enter');
  await page.waitForTimeout(1200);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出笔记' }).click();
      await page.getByRole('menuitem', { name: '整篇（HTML）' }).click();
    })(),
  ]);
  const html = readFileSync(await download.path(), 'utf8');

  /** The two lists, cut out of the page so the rest of the document cannot answer for them. */
  const list = (kind) =>
    new RegExp(`<nav class="toc ${kind}">.*?</nav>`, 'su').exec(html)?.[0] ?? '';
  const tables = list('tables');
  const listings = list('listings');

  if (!tables.includes('<li><a href="#训练">表格 1: 训练记录</a></li>')) {
    throw new Error(`表格那一份没有这一行：\n${tables}`);
  }
  if (!tables.includes('<li>表格 2: 没有名字的表</li>')) {
    throw new Error(`没有名字的那张表应当不带链接地列出来：\n${tables}`);
  }
  if (tables.includes('只有名字的表')) {
    throw new Error(`没有题的表不该进这份清单：\n${tables}`);
  }
  if (!listings.includes('<li><a href="#例子">代码 1: 一段代码</a></li>')) {
    throw new Error(`代码那一份没有这一行：\n${listings}`);
  }
  /* A row that points somewhere is only honest if the page carries that id. */
  if (!html.includes('<table id="训练">') || !html.includes('<pre id="例子">')) {
    throw new Error('清单里的链接没有落到页面上：表格或代码块丢了它自己的 id');
  }

  console.log(`${download.suggestedFilename()}：两份清单都在`);
  console.log(`表格：${tables.replace(/<\/?[^>]+>/gu, ' ').trim().replace(/\s+/gu, ' ')}`);
  console.log(`代码：${listings.replace(/<\/?[^>]+>/gu, ' ').trim().replace(/\s+/gu, ' ')}`);
} finally {
  await browser.close();
}
