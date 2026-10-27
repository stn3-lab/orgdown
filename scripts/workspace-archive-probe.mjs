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

import { readFileSync } from 'node:fs';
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
  for (const wanted of ['notes/间隔重复.org', 'journal/2026/2026-09-14.org']) {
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
  for (const path of ['notes/间隔重复.org', 'journal/2026/2026-09-14.org']) {
    const fromArchive = files.get(path);
    const fromDisk = readFileSync(join(fixture, path));
    if (fromArchive === undefined || !Buffer.from(fromArchive).equals(fromDisk)) {
      throw new Error(`压缩包里的 ${path} 和盘上的不是同一份字节`);
    }
  }

  console.log(
    `压缩包里有 ${listing.length} 个文件：notes/ 与 journal/ 的原文件（演示工作区里没有附件，规则里带上它们），没有 .orgdown/`,
  );
  console.log('抽两份比对：文稿与日记桶都与工作区里的字节相同');
} finally {
  await browser.close();
}
