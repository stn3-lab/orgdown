#!/usr/bin/env node
/**
 * A picture is not a passage (`ADR-0208`).
 *
 * `#+INCLUDE:` reads a file as text. Org will happily put a PNG's own bytes into
 * the buffer — measured on Emacs 31.1, replacement characters and all — and this
 * application did the same thing through whatever its reader made of the file.
 * A note that says `#+INCLUDE: "journal/attachments/shot.png"` therefore ended
 * up with garbage in the middle of it, and nothing said why.
 *
 * The probe writes two entries in the real application: one whose directive
 * points at a picture, and one that quotes a note. The first card must say what
 * the file is and which spelling to use instead — `[[file:…]]` — with the line
 * left where it was written; the second must show the passage, which is what
 * makes the first sentence specific rather than a card that always complains.
 *
 * The picture is refused **by what the file is**, not by whether it is there, so
 * the probe does not need one to exist in the workspace: that is also why
 * nothing is read (unit-tested), and why a directive naming a picture is
 * refused as a picture.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/include-binary-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** A picture path, and a note that really exists in the dataset. */
const PICTURE = 'journal/attachments/shot.png';
const NOTE = '间隔重复';
const NOTE_LINE = '忘记不是失败';
/** A phrase only the control entry holds, so the locator cannot match another. */
const CONTROL = '顶格引用对照组';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.type(`#+INCLUDE: "${PICTURE}"`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000);

  /*
   * And a control: the same shape of directive pointing at text. It carries a
   * marker of its own, because the timeline already holds entries that mention
   * the quoted note — a locator that matched one of those would answer a
   * question nobody asked.
   */
  await composer.click();
  await page.keyboard.type(CONTROL);
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type(`#+INCLUDE: "notes/${NOTE}.org"`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  const refusal = page.getByText(/是一张图片，不是文字/u).first();
  await refusal.waitFor({ timeout: 20000 });
  const card = await page.locator('[data-entry-id]', { hasText: PICTURE }).last().innerText();

  if (!card.includes(`[[file:${PICTURE}]]`)) {
    throw new Error(`拒绝的句子没有指出该用的写法：\n${card}`);
  }
  /* The card names the file it is about, so the reader knows what to fix. */
  if (!card.includes(PICTURE)) {
    throw new Error(`卡片没有说清是哪个文件：\n${card}`);
  }
  /* The control: text is still quoted, so the sentence is about this file. */
  const quoted = await page.locator('[data-entry-id]', { hasText: CONTROL }).last().innerText();
  if (!quoted.includes(NOTE_LINE)) {
    throw new Error(`引用文稿的那一条没有展开（对照组）：\n${quoted}`);
  }
  console.log('卡片说「是一张图片，不是文字」，指出是哪个文件、以及正文里该用 [[file:…]]');
  console.log('引用文稿的那一条照常展开（对照组）');
} finally {
  await browser.close();
}
