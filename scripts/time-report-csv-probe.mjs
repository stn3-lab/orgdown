#!/usr/bin/env node
/**
 * The time report leaves as a spreadsheet (`F-TPM-007`, `ADR-0209`).
 *
 * `ADR-0184` answered "where did the time go" on the screen; nothing answered
 * "give me the numbers". People who track time bill it, chart it or keep it, and
 * a card nobody can copy out of is a card they retype.
 *
 * The probe records a sitting the way a person does — the tasks page's 「补一条」,
 * the same flow `scripts/time-by-tag-probe.mjs` uses — then opens 洞察 ▸ 时间花在哪,
 * presses 「导出 CSV」 and reads the downloaded file: it must start with the
 * byte-order mark Excel needs, carry the header, the task's own minutes and the
 * sum the card is showing.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/time-report-csv-probe.mjs --seed demo
 * ```
 */

import { readFileSync } from 'node:fs';
import { openPage, waitForWorkspace } from './lib/browser.mjs';
import { recentDay } from './lib/recent-day.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The demo's open task (the label the row's own control carries), and a sitting. */
const TASK = /^更多：下周把/u;
/**
 * The title the report uses: the task's own text.
 *
 * It holds quotes, so the CSV cell for it *has* to be quoted and its quotes
 * doubled — the probe's row is therefore also a check of the escaping, on real
 * data rather than a fixture.
 */
const TITLE = '下周把"试一周"的结论写回 [[orgdown://note/间隔重复][间隔重复]]';
/** The cell that title becomes, by RFC 4180's rule. */
const CELL = `"${TITLE.replace(/"/gu, '""')}"`;
/*
 * Yesterday, because the card reports "最近 7 天" and a literal date falls out of
 * that window as the clock moves on — which is exactly what happened to
 * `2026-09-16`, and what made this probe report an empty report as if the export
 * were broken (`ADR-0254`).
 */
const DAY = recentDay(1);
const START = `${DAY}T09:00`;
const END = `${DAY}T10:30`;

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/tasks?list=all`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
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

  await page.goto(`${base}/review/discover`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(1500);
  const card = page.getByRole('region', { name: '时间花在哪' });
  await card.waitFor({ timeout: 20000 });
  const onScreen = await card.innerText();
  if (!onScreen.includes(TITLE) || !onScreen.includes('1:30')) {
    throw new Error(`卡片上没有那 1 小时 30 分：\n${onScreen}`);
  }

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    card.getByRole('button', { name: '把计时报表导出成 CSV' }).click(),
  ]);
  const raw = readFileSync(await download.path(), 'utf8');

  if (raw.charCodeAt(0) !== 0xfeff) {
    throw new Error('导出的 CSV 没有字节序标记，Excel 会把中文读成乱码');
  }
  const csv = raw.slice(1);
  if (!csv.startsWith('任务,分钟,时长\n')) {
    throw new Error(`表头不是第一行：\n${csv}`);
  }
  if (!csv.includes(`${CELL},90,1:30`)) {
    throw new Error(`报表里没有那一行：\n${csv}`);
  }
  /*
   * The demo workspace keeps other sittings, so the sum is every task row's
   * minutes added up — the probe adds 90 and asks the file to say so, rather
   * than asking it to forget what was already there.
   */
  const rows = csv
    .split('\n')
    .filter((line) => line.length > 0 && line !== '任务,分钟,时长' && !line.startsWith('合计,'))
    .map((line) => /,(\d+),(\d+:\d{2})$/u.exec(line))
    .filter((match) => match !== null)
    .map((match) => Number(match[1]));
  const total = rows.reduce((sum, minutes) => sum + minutes, 0);
  const hours = Math.floor(total / 60);
  const minutes = String(total % 60).padStart(2, '0');
  if (!rows.includes(90)) {
    throw new Error(`报表里没有那 90 分钟：\n${csv}`);
  }
  if (!csv.includes(`合计,${String(total)},${String(hours)}:${minutes}`)) {
    throw new Error(`合计那一行不对，各行加起来是 ${String(total)} 分钟：\n${csv}`);
  }

  console.log(`${download.suggestedFilename()}：表头、那一行和合计都在`);
  console.log(`文件以字节序标记开头，Excel 能直接读：${csv.split('\n').slice(0, 3).join(' / ')}`);
} finally {
  await browser.close();
}
