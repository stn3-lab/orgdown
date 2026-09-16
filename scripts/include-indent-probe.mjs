#!/usr/bin/env node
/**
 * An indented `#+INCLUDE:` indents the passage Org would indent (`ADR-0206`).
 *
 * Org's `ind` rule, from `ox.el` and measured on Emacs 31.1: a passage keeps the
 * **directive's own indentation until the first headline** — and nothing after
 * that, because a headline cannot be indented without becoming something else.
 * This application carried the text in and dropped the indentation, so a note
 * that quoted another one from inside a margin came back flush left.
 *
 * The probe writes two notes in the real application — a passage with no
 * headline in it, and a host whose directive is indented by three spaces — then
 * exports the host as Markdown and reads the file: the quoted line has to arrive
 * with its three spaces, and the unindented control has to arrive without them.
 * Export is where leading whitespace is visible as text.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/include-indent-probe.mjs --seed demo
 * ```
 */

import { readFileSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The quoted note: prose, and no headline anywhere in it. */
const QUOTED = '被引的散文';
const QUOTED_LINE = '这一段是别人的文字。';
/** The host notes, so the two exports can be told apart. */
const INDENTED = '缩进的引文';
const FLUSH = '顶格的引文';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** Creates a note with a body, from the notes page. */
const makeNote = async (title, lines) => {
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  const field = page.getByLabel('新笔记标题');
  await field.fill(title);
  await field.press('Enter');
  await page.waitForURL(/\/notes\/[^/]+$/u, { timeout: 30000 });

  const editor = page.locator('.cm-content');
  let box = null;
  for (let attempt = 0; attempt < 40 && box === null; attempt += 1) {
    await page.waitForTimeout(250);
    box = await editor.boundingBox({ timeout: 1000 }).catch(() => null);
  }
  if (box === null) {
    throw new Error(`「${title}」没有能落光标的地方`);
  }
  await page.mouse.click(box.x + box.width / 2, box.y + 12);
  await page.keyboard.insertText(lines[0]);
  for (const line of lines.slice(1)) {
    await page.keyboard.press('Enter');
    if (line !== '') {
      await page.keyboard.insertText(line);
    }
  }
  await page.waitForTimeout(300);
  await page.keyboard.press('Meta+Enter');
  await page.waitForTimeout(1000);
};

/** Exports the note the page is showing as Markdown, and reads the file. */
const exportMarkdown = async () => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出笔记' }).click();
      await page.getByRole('menuitem', { name: '整篇（Markdown）' }).click();
    })(),
  ]);
  return readFileSync(await download.path(), 'utf8');
};

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  await makeNote(QUOTED, [QUOTED_LINE]);
  /*
   * The control first: the same passage, quoted from column 0. Each host is
   * exported while its own page is open — the export is of the note being
   * shown, which is also the shape a person works in.
   */
  await makeNote(FLUSH, [`#+INCLUDE: "notes/${QUOTED}.org"`]);
  const flush = await exportMarkdown();
  /* And the case this record is about. */
  await makeNote(INDENTED, [`   #+INCLUDE: "notes/${QUOTED}.org"`]);
  const indented = await exportMarkdown();

  /** The line the passage arrived on, and how far in it starts. */
  const indentOf = (markdown, host) => {
    const lines = markdown.split('\n');
    const start = lines.findIndex((line) => line.includes(host));
    if (start === -1) {
      throw new Error(`导出的文件里没有「${host}」：\n${markdown}`);
    }
    const quoted = lines.slice(start + 1).find((line) => line.includes(QUOTED_LINE));
    if (quoted === undefined) {
      throw new Error(`「${host}」那一篇里没有引来的那句：\n${markdown}`);
    }
    return (quoted.match(/^[\t ]*/u)?.[0] ?? '').length;
  };

  const flushIndent = indentOf(flush, FLUSH);
  const indentedIndent = indentOf(indented, INDENTED);

  if (flushIndent !== 0) {
    throw new Error(`顶格的指令把引文缩进了 ${flushIndent} 格，Org 不会缩`);
  }
  if (indentedIndent !== 3) {
    throw new Error(`缩进 3 格的指令，引文缩进了 ${indentedIndent} 格，应该是 3`);
  }
  console.log(`顶格的指令：引文顶格（0 格）`);
  console.log(`缩进 3 格的指令：引文跟着缩进 3 格——与 Org 的 ind 规则一致`);
} finally {
  await browser.close();
}
