#!/usr/bin/env node
/**
 * Where the recorded time of a month went (`F-TPM-007`, `ADR-0184`).
 *
 * A clock is filed under a task in a document, and the document carries the tags
 * the user gave it. This records an hour on a task that lives in a tagged entry,
 * then opens the calendar on that month and reads the sidebar: the tag, the time,
 * and the sentence that says the rows do not add up (an interval counts under
 * every tag of its document).
 *
 * It also turns the calendar to a month with nothing recorded, because a report
 * about a different stretch of time than the grid is a second answer to "what am
 * I looking at".
 *
 * And it takes the rows out as a spreadsheet (`ADR-0210`): the file must start
 * with the byte-order mark Excel needs, carry the rule in the minutes column's
 * own name — an interval counts under every tag of its document, so the rows do
 * not add up and there is no total row — and hold the same `#复盘 · 0:45` the
 * sidebar is showing.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/time-by-tag-probe.mjs --seed demo
 * ```
 */

import { readFileSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The demo's open task that lives in the entry tagged `#复盘`. */
const TASK = /^更多：下周把/u;
const TAG = '复盘';
const START = '2026-09-16T09:00';
const END = '2026-09-16T09:45';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
try {
  // 1. An hour on a task that belongs to a tagged entry.
  await page.goto(`${base}/tasks?list=all`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: TASK }).click();
  await page.getByRole('menuitem', { name: '计时记录…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '补一条' }).click();
  await dialog.getByLabel('补记的开始时间').fill(START);
  await dialog.getByLabel('补记的结束时间').fill(END);
  await dialog.getByRole('button', { name: '保存补记的那一条' }).click();
  await dialog.getByLabel('结束时间').waitFor({ timeout: 15000 });
  await page.keyboard.press('Escape');

  // 2. The month it landed in, by tag.
  await page.goto(`${base}/review/time?scale=month&anchor=2026-09-01`, {
    waitUntil: 'domcontentloaded',
  });
  const sidebar = page.getByRole('navigation', { name: '日历来源' });
  await sidebar.getByText(`#${TAG}`).waitFor({ timeout: 15000 });
  const listed = await sidebar.innerText();
  if (!listed.includes('0:45')) {
    throw new Error(`时间去向里没有那 45 分钟：\n${listed}`);
  }
  if (!listed.includes('各项相加会大于总时长')) {
    throw new Error(`没有说清"一行算在多个标签下"这件事：\n${listed}`);
  }

  /* And the same rows leave as a file, in the same order. */
  const exportButton = sidebar.getByRole('button', { name: '把时间去向导出成 CSV' });
  await exportButton.waitFor({ timeout: 20000 });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportButton.click(),
  ]);
  const raw = readFileSync(await download.path(), 'utf8');
  if (raw.charCodeAt(0) !== 0xfeff) {
    throw new Error('导出的 CSV 没有字节序标记，Excel 会把中文读成乱码');
  }
  const csv = raw.slice(1);
  if (!csv.split('\n')[0]?.startsWith('标签,分钟（一条记录带多个标签时，会算在每个标签下）')) {
    throw new Error(`表头没有说出"会重复计入"这条规则：\n${csv}`);
  }
  if (!csv.includes(`${TAG},45,0:45,1`)) {
    throw new Error(`文件里没有那一行：\n${csv}`);
  }
  if (csv.includes('合计')) {
    throw new Error(`这份报表不该有合计（各项相加不等于期间时长）：\n${csv}`);
  }

  // 3. A month with nothing recorded: the report follows the grid.
  await page.goto(`${base}/review/time?scale=month&anchor=2026-08-01`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(1200);
  if ((await sidebar.getByText('时间去向').count()) !== 0) {
    throw new Error('换到没有记录的月份，时间去向还在');
  }

  console.log(`记在「#${TAG}」那条记录里的 45 分钟，出现在同一个月的「时间去向」里`);
  console.log(
    `侧栏写着：${listed
      .split('\n')
      .filter((line) => line.trim() !== '')
      .slice(-4)
      .join(' / ')}`,
  );
  console.log(`${download.suggestedFilename()}：${csv.trimEnd().split('\n').join(' / ')}`);
  console.log('换到没有记录的月份，这一块自己消失');
} finally {
  await browser.close();
}
