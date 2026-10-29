#!/usr/bin/env node
/**
 * The two corrections a recorded hour can need (`F-TPM-007`, `ADR-0182`, `ADR-0183`).
 *
 * A clock started on the wrong thing used to be fixed by hand: delete the line
 * here, add it there. One sitting that covered two things used to be one line
 * that attributes the whole of it to one task. This walks the real screens and
 * checks both: record an interval on one task, move it to another (it arrives
 * with its times, once), then split it there (two lines, in place, with each
 * half's own duration).
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/clock-corrections-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** Two tasks the demo workspace holds, and the hour a probe records. */
const FROM = '清空收件箱';
const TO = '挑一件下周要试的事';
const START = '2026-09-16T09:00';
const END = '2026-09-16T09:45';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/**
 * Opens one task's clock records from its row menu.
 *
 * @param task - The task whose records to open.
 * @returns The dialog.
 */
const openRecords = async (task) => {
  await page.getByRole('button', { name: `更多：${task}` }).click();
  await page.getByRole('menuitem', { name: '计时记录…' }).click();
  return page.getByRole('dialog');
};

try {
  await page.goto(`${base}/tasks?list=all`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  // 1. An hour on the wrong task: 「补一条」 with both ends typed out.
  let dialog = await openRecords(FROM);
  await dialog.getByRole('button', { name: '补一条' }).click();
  await dialog.getByLabel('补记的开始时间').fill(START);
  await dialog.getByLabel('补记的结束时间').fill(END);
  await dialog.getByRole('button', { name: '保存补记的那一条' }).click();
  /*
   * The two ends are the platform's own date-time controls, so what the file
   * says is read out of them — the visible words are the duration.
   */
  const end = dialog.getByLabel('结束时间');
  await end.waitFor({ timeout: 15000 });
  if ((await end.inputValue()) !== END) {
    throw new Error(`补的那一条没有写对：${await end.inputValue()}`);
  }

  // 2. Move it to the other task.
  await dialog.getByRole('button', { name: '挪到别的任务：第 1 条' }).click();
  /*
   * The picker lists the first few tasks and is narrowed by typing, so a
   * workspace with more than a handful of open tasks is searched, not scrolled:
   * this is the same gesture a person makes, and it does not depend on where in
   * the list the target happens to fall.
   */
  await dialog.getByLabel('搜索任务').fill(TO);
  await dialog.getByRole('button', { name: new RegExp(`^${TO}`, 'u') }).click();
  await dialog.getByText('这件任务还没有计时记录。').waitFor({ timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);

  // 3. The other task has it, with the times it was recorded with.
  dialog = await openRecords(TO);
  const movedEnd = dialog.getByLabel('结束时间');
  await movedEnd.waitFor({ timeout: 15000 });
  if ((await movedEnd.inputValue()) !== END) {
    throw new Error(`移过去之后再读，时间不是原来那条：${await movedEnd.inputValue()}`);
  }
  if ((await dialog.getByRole('button', { name: /^删除第/u }).count()) !== 1) {
    throw new Error(`移过去之后不止一条：\n${await dialog.innerText()}`);
  }

  // 4. And it was really two things: split it where the work broke.
  await dialog.getByRole('button', { name: '拆成两条：第 1 条' }).click();
  const middle = dialog.getByLabel('拆开的中间时刻');
  // It opens on the middle of the sitting; the user types where the break was.
  const suggested = await middle.inputValue();
  await middle.fill('2026-09-16T09:20');
  await dialog.getByRole('button', { name: '保存拆开后的两条：第 1 条' }).click();
  await page.waitForTimeout(1200);

  const ends = await dialog.getByLabel('结束时间').all();
  const values = await Promise.all(ends.map(async (field) => field.inputValue()));
  if ((await dialog.getByRole('button', { name: /^删除第/u }).count()) !== 2) {
    throw new Error(`拆开之后不是两条：\n${await dialog.innerText()}`);
  }
  if (values.join(' ') !== '2026-09-16T09:20 2026-09-16T09:45') {
    throw new Error(`两段的结尾不对：${values.join(' ')}`);
  }

  console.log(`记在「${FROM}」上的一小时，挪到「${TO}」之后还在，时间和条数都对`);
  console.log(`原任务现在说：这件任务还没有计时记录。`);
  console.log(`在那边拆开：一段到 09:20、一段到 09:45（表单默认给的是中点 ${suggested}）`);
} finally {
  await browser.close();
}
