#!/usr/bin/env node
/**
 * A note can ask to be seen on a day (`F-LR-003` US3.1, `ADR-0213`).
 *
 * The review page answers "what did I write that nothing has come of"; it could
 * not answer the other half of coming back to things — "this one, on this day".
 * The line is the author's, in their own file:
 *
 * ```org
 * #+REVIEW: 2026-10-01
 * ```
 *
 * The probe writes two notes, one asking for **today** and one for a day that has
 * not come, and reads the review page: the first must be listed with the day it
 * asked for, and the second must not be there. The second is half the
 * measurement — a section that listed every note with a date would pass the first
 * check.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/note-review-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** Local day, `YYYY-MM-DD`, the way the application spells one. */
const dayOf = (offset) => {
  const at = new Date();
  at.setDate(at.getDate() + offset);
  const pad = (value) => String(value).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

const TODAY = dayOf(0);
const LATER = dayOf(30);
/** Two notes, so "listed" and "not listed" are both measured. */
const DUE = '今天该看的';
const FUTURE = '下个月才看的';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** Creates a note with a body, from the notes page. */
const makeNote = async (title, body) => {
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  const field = page.getByLabel('新笔记标题');
  await field.fill(title);
  await field.press('Enter');
  await page.waitForURL(/\/notes\/[^/]+$/u, { timeout: 30000 });

  const editor = page.locator('.cm-content');
  let box = null;
  for (let attempt = 0; attempt < 40 && box === null; attempt += 1) {
    await page.waitForTimeout(250);
    box = await editor.boundingBox({ timeout: 1000 }).catch(() => null);
  }
  if (box === null) {
    throw new Error(`「${title}」没有能落光标的地方`);
  }
  await page.mouse.click(box.x + box.width / 2, box.y + 12);
  await page.keyboard.insertText(body);
  await page.waitForTimeout(300);
  await page.keyboard.press('Meta+Enter');
  await page.waitForTimeout(1000);
};

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  await makeNote(DUE, `前一段。\n\n#+REVIEW: ${TODAY}`);
  await makeNote(FUTURE, `前一段。\n\n#+REVIEW: ${LATER}`);

  await page.goto(`${base}/review`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const section = page.getByRole('region', { name: '该重看的笔记' });
  await section.waitFor({ timeout: 20000 });
  const listed = await section.innerText();

  if (!listed.includes(DUE)) {
    throw new Error(`约在今天的那篇没有出现：\n${listed}`);
  }
  if (!listed.includes(TODAY)) {
    throw new Error(`没有说它约的是哪一天：\n${listed}`);
  }
  if (listed.includes(FUTURE)) {
    throw new Error(`还没到日子的一篇也出现了：\n${listed}`);
  }

  /* And the row goes to the note it names. */
  const [opened] = await Promise.all([
    page.waitForEvent('popup').catch(() => null),
    section.getByRole('link', { name: new RegExp(DUE, 'u') }).click(),
  ]);
  await opened?.close();
  await page.waitForURL(new RegExp(`/notes/${encodeURIComponent(DUE)}`), { timeout: 20000 });

  console.log(`「该重看的笔记」里是「${DUE}」，写着约的是 ${TODAY} · 今天`);
  console.log(`约在 ${LATER} 的那一篇不在里面，点开落在那一篇笔记上`);
} finally {
  await browser.close();
}
