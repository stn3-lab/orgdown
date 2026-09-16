#!/usr/bin/env node
/**
 * A code block can be copied (`F-OE-006` AC4, `ADR-0212`).
 *
 * A snippet on a page is there to be run somewhere else, and getting it there
 * meant selecting it by hand — which is the moment a drag misses the first
 * character, or takes the highlighting's line numbers with it. The reading
 * surface drew code blocks with no way to take one.
 *
 * The probe writes one in the timeline and presses the button: the clipboard
 * must hold **exactly** the block's text — the file, not the drawing — and the
 * button must say so. The exactness is the measurement: a copy that carried the
 * syntax spans or a stray newline would look right on a screenshot.
 *
 * It presses the same button on a table and on a quotation too (`ADR-0214`):
 * the table must come out as **tab-separated values** (what a spreadsheet pastes
 * as a table) and the quotation as its own lines, without the block markers or
 * the frame around them.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/code-copy-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The block, as a person would type it. */
const CODE = ['const a = 1;', 'const b = a + 1;'];
/** The table, and what it must become on the clipboard (`ADR-0214`). */
const TABLE = ['| 甲 | 乙 |', '|----+----|', '| 1  | 2  |'];
const TABLE_TSV = '甲\t乙\n1\t2';
/** The quotation, and the lines the clipboard must hold. */
const QUOTE = ['引用的一段话。', '第二行。'];
const QUOTE_TEXT = QUOTE.join('\n');

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  /* A page may read the clipboard it was allowed to write (`ADR-0212`). */
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const composer = page.getByLabel('写点什么');
  await composer.click();
  const lines = [
    '试一段代码：',
    '#+BEGIN_SRC js',
    ...CODE,
    '#+END_SRC',
    '',
    ...TABLE,
    '',
    '#+BEGIN_QUOTE',
    ...QUOTE,
    '#+END_QUOTE',
  ];
  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      await page.keyboard.press('Shift+Enter');
    }
    await page.keyboard.type(line);
  }
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  const card = page.locator('[data-entry-id]', { hasText: '试一段代码' }).last();
  await card.waitFor({ timeout: 20000 });
  /*
   * `exact` matters here: the card around the code is itself a button, and its
   * accessible name is its whole contents — the copy button's own label
   * included. A substring match would find two things and measure neither.
   */
  const button = card.getByRole('button', { name: '复制这段代码', exact: true });
  await button.waitFor({ timeout: 20000 });
  await button.click();

  /* The button says what happened … */
  await card
    .getByRole('button', { name: '已复制这段代码', exact: true })
    .waitFor({ timeout: 10000 });

  /* … and the clipboard holds the block, exactly. */
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  if (copied !== CODE.join('\n')) {
    throw new Error(`剪贴板里不是那段代码本身：\n${JSON.stringify(copied)}`);
  }

  console.log(`复制按钮按下之后，剪贴板里是 ${JSON.stringify(copied)}`);
  console.log('字符与文件里的一模一样：颜色与标记都没有跟着走');

  /* The same button, on a table: what a spreadsheet pastes as a table. */
  await card.getByRole('button', { name: '复制这张表', exact: true }).click();
  await card.getByRole('button', { name: '已复制这张表', exact: true }).waitFor({ timeout: 10000 });
  const table = await page.evaluate(() => navigator.clipboard.readText());
  if (table !== TABLE_TSV) {
    throw new Error(`表格复制出来的不是制表符分隔的值：${JSON.stringify(table)}`);
  }
  console.log(`表格粘出来是 ${JSON.stringify(table)}：制表符分隔，电子表格认这个`);

  /* And on a quotation: its own lines, without the markers or the frame. */
  await card.getByRole('button', { name: '复制这段引用', exact: true }).click();
  await card
    .getByRole('button', { name: '已复制这段引用', exact: true })
    .waitFor({ timeout: 10000 });
  const quote = await page.evaluate(() => navigator.clipboard.readText());
  if (quote !== QUOTE_TEXT) {
    throw new Error(`引用复制出来的不是它自己那几行：${JSON.stringify(quote)}`);
  }
  console.log(`引用粘出来是 ${JSON.stringify(quote)}：只有那几行，没有 #+BEGIN_QUOTE`);
} finally {
  await browser.close();
}
