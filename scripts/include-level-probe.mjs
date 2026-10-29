#!/usr/bin/env node
/**
 * An include comes in at the level its line sits at (`F-OE-006`, `ADR-0190`).
 *
 * `:minlevel` is Org's, and this application ignored it: a section that quoted a
 * whole note showed that note's headings at the section's own level, while Emacs
 * put them one level deeper — a difference between two documents that look the
 * same in the file and are not.
 *
 * Export is where levels are visible as text: the reading surfaces draw a
 * passage without saying how deep its headings are, and the export writes the
 * stars. So the probe writes two entries in the timeline — one that quotes a
 * note under a heading, and one whose directive says `:minlevel 3` — exports
 * the timeline as Markdown, and compares the passage's heading level with the
 * heading it was written under. It measures the **difference**, not the absolute
 * number, because the export's own heading offset is a different rule.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/include-level-probe.mjs --seed demo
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

/** The note both entries quote, and the heading it starts with. */
const QUOTED = '间隔重复';
const QUOTED_HEADING = '为什么有效';

/** The two host headings, so the exported text can be attributed. */
const PLAIN_HOST = '引文按位置';
const MINLEVEL_HOST = '引文按 minlevel';

/**
 * Writes one entry at the top of the timeline.
 * @param page - The page.
 * @param lines - The entry's lines.
 */
const capture = async (page, lines) => {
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

/**
 * The `#`-depth the quoted note's first heading arrived at under one entry.
 *
 * The scan is scoped by indentation: an entry's own lines are more indented than
 * the entry, and the next entry is not.
 *
 * @param markdown - The exported file.
 * @param host - Text of the heading the directive was written under.
 * @returns The number of `#`, or `null` when nothing was found.
 */
const passageDepthUnder = (markdown, host) => {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => line.includes(host));
  if (start === -1) {
    return null;
  }

  const hostIndent = (lines[start].match(/^\s*/u)?.[0] ?? '').length;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim() === '') {
      continue;
    }
    const indent = (line.match(/^\s*/u)?.[0] ?? '').length;
    if (indent <= hostIndent) {
      break;
    }
    const match = /^\s*(?:-\s*)?(#+)\s+为什么有效/u.exec(line);
    if (match !== null) {
      return match[1].length;
    }
  }

  return null;
};

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);

  await capture(page, [
    `* ${PLAIN_HOST}`,
    `#+INCLUDE: "notes/${QUOTED}.org"`,
  ]);
  await capture(page, [
    `* ${MINLEVEL_HOST}`,
    `#+INCLUDE: "notes/${QUOTED}.org" :minlevel 3`,
  ]);

  /* The timeline's own export, caught as a download and read back. */
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => {
      await page.getByRole('button', { name: '导出' }).click();
      await page.getByRole('menuitem', { name: 'Markdown（.md）' }).click();
    })(),
  ]);
  const markdown = readFileSync(await download.path(), 'utf8');

  const plainHost = (markdown.split('\n').find((line) => line.includes(PLAIN_HOST))?.match(/#+/u)?.[0] ?? '')
    .length;
  const minlevelHost = (
    markdown.split('\n').find((line) => line.includes(MINLEVEL_HOST))?.match(/#+/u)?.[0] ?? ''
  ).length;
  const plainQuoted = passageDepthUnder(markdown, PLAIN_HOST);
  const minlevelQuoted = passageDepthUnder(markdown, MINLEVEL_HOST);

  if (plainHost === 0 || minlevelHost === 0 || plainQuoted === null || minlevelQuoted === null) {
    throw new Error(`导出的 Markdown 里没有这几个标题：\n${markdown.slice(0, 2000)}`);
  }
  /*
   * The passage under `* 引文按位置` must be **one level deeper** than that
   * heading: Org's own rule with no parameter written at all. Both export
   * headings carry the same offset, so the difference is the rule.
   */
  if (plainQuoted - plainHost !== 1) {
    throw new Error(
      `引文没有落在指令所在的下一层（宿主 ${plainHost} 个 #，引文 ${plainQuoted} 个）：\n${markdown.slice(0, 2000)}`,
    );
  }
  /*
   * `:minlevel 3` is **absolute**, not relative to the host: Org makes the
   * smallest heading of the quoted file level 3 (`ox.el` computes
   * `offset = minlevel - min(levels)` and moves every heading by it). The host
   * heading here is level 1, so the same passage that arrived at level 2 above
   * arrives at level 3 — one deeper, and that is the difference to check.
   */
  if (minlevelQuoted - plainQuoted !== 1) {
    throw new Error(
      `:minlevel 3 没有把引文放到第三层（按位置时 ${plainQuoted} 个 #，写了 minlevel 之后 ${minlevelQuoted} 个）：\n${markdown.slice(0, 2000)}`,
    );
  }

  console.log(`${download.suggestedFilename()}（${markdown.length} 字节）`);
  console.log(`没有参数：宿主 ${'#'.repeat(plainHost)} ${PLAIN_HOST} → 引文 ${'#'.repeat(plainQuoted)} ${QUOTED_HEADING}（深一层）`);
  console.log(
    `写了 :minlevel 3：宿主 ${'#'.repeat(minlevelHost)} ${MINLEVEL_HOST} → 引文 ${'#'.repeat(minlevelQuoted)} ${QUOTED_HEADING}（最浅的标题就是第三层）`,
  );
} finally {
  await browser.close();
}
