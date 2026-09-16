#!/usr/bin/env node
/**
 * A video can be a card or already playing (`F-OE-006` AC9, `ADR-0216`).
 *
 * `ADR-0095` made a line that is only a video address a **card**: a name, the
 * address, a play control — and nothing fetched until it is pressed, so opening
 * a note does not tell a video service that it was opened. That is the right
 * default for a local-first workspace and it is not the only thing a reader may
 * want: somebody following along with a tutorial wants the player there.
 *
 * The probe writes an entry whose only line is a video address and reads the
 * timeline: with the default there must be **no frame at all**; with 设置 ▸
 * 视频预览 set to 常驻 it must be there **without anybody pressing play**, on the
 * no-cookie host. The card half is what makes the other half a choice rather than
 * a regression.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/video-preview-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** A video address, alone on its line — the shape the card rule is about. */
const VIDEO = 'https://youtu.be/dQw4w9WgXcQ';
const FRAME = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.type(VIDEO);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  /*
   * The card is found by the **address**, not by the words 「YouTube 视频」: the
   * player that 常驻 draws keeps the address in its caption and drops the
   * summary's title, so a locator that matched the title would look for a card
   * that is no longer the thing on screen.
   */
  const card = page.locator('[data-entry-id]', { hasText: VIDEO }).first();
  await card.waitFor({ timeout: 20000 });
  if ((await card.locator('iframe').count()) !== 0) {
    throw new Error('默认设置下，打开时间线就请求了视频站点');
  }
  console.log('默认：只有卡片，页面上没有任何 iframe（打开笔记不联络视频站点）');

  /* 常驻, the reader's own choice. */
  await page.getByRole('button', { name: '设置' }).first().click();
  const row = page
    .getByRole('group', { name: '视频预览', exact: true })
    .getByRole('button', { name: '常驻', exact: true });
  await row.waitFor({ timeout: 15000 });
  await row.click();
  await page.waitForTimeout(800);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  const playing = page.locator('[data-entry-id]', { hasText: VIDEO }).first();
  await playing.waitFor({ timeout: 20000 });
  const frame = playing.locator('iframe');
  await frame.waitFor({ timeout: 20000 });
  if ((await frame.getAttribute('src')) !== FRAME) {
    throw new Error(`常驻时画出来的不是那个播放器：${await frame.getAttribute('src')}`);
  }
  console.log(`设成常驻之后，播放器直接就在（${FRAME}），没有按过播放`);
} finally {
  await browser.close();
}
