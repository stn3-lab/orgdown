#!/usr/bin/env node
/**
 * Taking the workspace with you (`F-OI-001`, `ADR-0180`).
 *
 * The settings dialog's 「导出全部」 used to hand back one `.org` file of the
 * journal's buckets, concatenated — and the browser carriers keep notes too, in
 * files no export could reach. This walks the real screen: open the dialog,
 * press the button, catch the download, and look inside the archive with the
 * system's own `unzip` — the files at their own paths, byte for byte, and
 * `.orgdown/` (settings, plugin config, tokens) not in it.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/workspace-archive-probe.mjs --seed demo
 * ```
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage } from './lib/browser.mjs';
import { entriesOf } from './lib/zip-entries.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const fixture = join(repo, 'packages/orgdown-fixtures/workspaces/demo');

/**
 * The demo seed moves its journal dates so the newest bucket is today
 * (`relative-dates.ts`), so a path in the archive is the fixture's path shifted
 * by the days between the fixture's newest bucket and today.
 */
const pad = (value) => String(value).padStart(2, '0');
const dayNumber = (day) => {
  const [year, month, date] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date) / 86_400_000;
};
const dayOf = (number) => {
  const date = new Date(number * 86_400_000);
  return `${String(date.getUTCFullYear())}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
};
const todayDay = () => {
  const now = new Date();
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};
const fixtureDays = readdirSync(join(fixture, 'journal'), { recursive: true })
  .map((entry) => /(\d{4}-\d{2}-\d{2})\.org$/u.exec(String(entry))?.[1])
  .filter((day) => day !== undefined);
const newestDay = fixtureDays.reduce((newest, day) => (day > newest ? day : newest));
const offset = dayNumber(todayDay()) - dayNumber(newestDay);
/** The path a fixture file has in the seeded workspace. */
const seeded = (path) =>
  path.replace(
    /^journal\/(\d{4})\/(\d{4}-\d{2}-\d{2})\.org$/u,
    (_whole, _year, day) => {
      const moved = dayOf(dayNumber(day) + offset);
      return `journal/${moved.slice(0, 4)}/${moved}.org`;
    },
  );
const NOTE = 'notes/间隔重复.org';
const BUCKET = seeded('journal/2026/2026-09-14.org');

/*
 * The same shift `relative-dates.ts` applies before seeding, so the archive can
 * be compared with the file it came from. A change to that rule has to be made
 * in both — the probe is asserting an equality, not re-deriving a preference.
 */
const LONG_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekdayOf = (day, short) => {
  const [year, month, date] = day.split('-').map(Number);
  const names = short ? SHORT_WEEKDAYS : LONG_WEEKDAYS;
  return names[new Date(Date.UTC(year, month - 1, date)).getUTCDay()];
};
const move = (day) => dayOf(dayNumber(day) + offset);
const shiftedText = (text) =>
  text
    .replace(/^#\+TITLE: (\d{4}-\d{2}-\d{2})$/gmu, (_whole, day) => `#+TITLE: ${move(day)}`)
    .replace(/^(\*+ )(\d{4}-\d{2}-\d{2})(?: ([A-Za-z]+))?/gmu, (_whole, stars, day, weekday) =>
      weekday === undefined ? `${stars}${move(day)}` : `${stars}${move(day)} ${weekdayOf(move(day), false)}`,
    )
    .replace(/(:(?:CREATED|UPDATED):\s*)(\d{4}-\d{2}-\d{2})/gu, (_whole, lead, day) => `${lead}${move(day)}`)
    .replace(/([<[])(\d{4}-\d{2}-\d{2})(?: ([A-Za-z]{3}))?/gu, (_whole, open, day, weekday) =>
      weekday === undefined ? `${open}${move(day)}` : `${open}${move(day)} ${weekdayOf(move(day), true)}`,
    );

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  await page.getByRole('button', { name: '设置' }).first().click();
  const button = page.getByRole('button', { name: '导出全部' });
  await button.waitFor({ timeout: 15000 });

  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const archive = await download.path();
  if (archive === null) {
    throw new Error('没有拿到下载的文件');
  }
  console.log(`下载：${download.suggestedFilename()}（${readFileSync(archive).length} 字节）`);

  const files = entriesOf(readFileSync(archive));
  const listing = [...files.keys()];
  for (const wanted of [NOTE, BUCKET]) {
    if (!listing.includes(wanted)) {
      throw new Error(`压缩包里没有 ${wanted}：${listing.join(', ')}`);
    }
  }
  const leaked = listing.filter((path) => path.startsWith('.orgdown/'));
  if (leaked.length > 0) {
    throw new Error(`压缩包带上了应用自己的状态：${leaked.join(', ')}`);
  }

  /*
   * And the bytes are the bytes: what is in the archive is what is on disk,
   * compared with the fixture the dataset was built from — a note, and a journal
   * bucket (the file the old 「导出全部」 concatenated and lost the path of).
   */
  for (const [inArchive, onDisk] of [
    [NOTE, NOTE],
    [BUCKET, 'journal/2026/2026-09-14.org'],
  ]) {
    const fromArchive = files.get(inArchive);
    const fromDisk = shiftedText(readFileSync(join(fixture, onDisk), 'utf8'));
    if (fromArchive === undefined || Buffer.from(fromArchive).toString('utf8') !== fromDisk) {
      throw new Error(`压缩包里的 ${inArchive} 和盘上的不是同一份字节`);
    }
  }

  console.log(
    `压缩包里有 ${listing.length} 个文件：notes/ 与 journal/ 的原文件（演示工作区里没有附件，规则里带上它们），没有 .orgdown/`,
  );
  console.log('抽两份比对：文稿与日记桶都与工作区里的字节相同');
} finally {
  await browser.close();
}
