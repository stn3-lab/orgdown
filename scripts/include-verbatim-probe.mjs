#!/usr/bin/env node
/**
 * A directive inside a source block is code, not a request (`ADR-0207`).
 *
 * `#+INCLUDE:` is read line by line here, so a line that *looks* like a
 * directive was expanded wherever it stood — including inside a `#+BEGIN_SRC`
 * block, where Org's own expander asks whether the line is a **keyword** and
 * gets no for an answer (measured on Emacs 31.1: `src`, `example`, `export` and
 * `verse` are copied; `quote` and a drawer are read).
 *
 * The probe writes both entries in the real application — one with the directive
 * inside a source block, one with it at top level — exports the timeline as
 * Markdown, and reads the file: the first must still contain the directive line
 * and **none** of the quoted note's text, the second must contain the quoted
 * text. The control is half the measurement: "nothing was expanded" and "the
 * export is broken" look the same without it.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/include-verbatim-probe.mjs --seed demo
 * ```
 *
 * It needs `--seed demo`: the directive points at `notes/间隔重复.org`, which is
 * part of the shipped dataset.
 */

import { readFileSync } from 'node:fs';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The note both entries point at, and a line from inside it. */
const QUOTED = '间隔重复';
const QUOTED_LINE = '忘记不是失败';
const DIRECTIVE = `#+INCLUDE: "notes/${QUOTED}.org"`;

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** Writes one entry at the top of the timeline. */
const capture = async (lines) => {
  await page.getByLabel('写点什么').click();
  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      await page.keyboard.press('Shift+Enter');
    }
    await page.keyboard.type(line);
  }
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
};

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);

  await capture(['* 代码里的指令', '#+BEGIN_SRC org', DIRECTIVE, '#+END_SRC']);
  await capture(['* 顶格的指令', DIRECTIVE]);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出' }).click();
      await page.getByRole('menuitem', { name: 'Markdown（.md）' }).click();
    })(),
  ]);
  const markdown = readFileSync(await download.path(), 'utf8');

  /** The slice of the export that belongs to one entry, by its first line. */
  const entryTextOf = (host) => {
    const lines = markdown.split('\n');
    const start = lines.findIndex((line) => line.includes(host));
    if (start === -1) {
      throw new Error(`导出的文件里没有「${host}」：\n${markdown.slice(0, 1500)}`);
    }
    const next = lines.findIndex((line, index) => index > start && /^\s{0,2}-\s/u.test(line));
    return lines.slice(start, next === -1 ? undefined : next).join('\n');
  };

  const inCode = entryTextOf('代码里的指令');
  const atTop = entryTextOf('顶格的指令');

  if (!inCode.includes(DIRECTIVE)) {
    throw new Error(`代码块里的那一行没有原样留在导出里：\n${inCode}`);
  }
  if (inCode.includes(QUOTED_LINE)) {
    throw new Error(`代码块里的指令还是被展开了：\n${inCode}`);
  }
  if (!atTop.includes(QUOTED_LINE)) {
    throw new Error(`顶格的指令没有展开（对照组）：\n${atTop}`);
  }
  console.log('代码块里的指令原样留着，引文没有进来；顶格的指令照常展开');
} finally {
  await browser.close();
}
