#!/usr/bin/env node
/**
 * The surfaces that find *one* thing by name, when the keyboard put a space in it
 * (`ADR-0171`, `ADR-0179`).
 *
 * The workspace search learned to compare folded text in `ADR-0171` — case, the
 * difference between full-width and half-width, and whitespace are all things a
 * keyboard invents. The surfaces that look up a single note or tag did not: 「间隔 重复」
 * is what an input method produces for 间隔重复, and the quick switcher answered
 * «no such note» on the one screen whose whole job is going to a note by name.
 *
 * It drives the switcher (`Mod+P`) against the demo workspace and asks the
 * question the reader asks: does the note come up?
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/folded-lookup-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The note in the demo dataset, and the two ways of typing its name. */
const NOTE = '间隔重复';
const WITH_A_SPACE = '间隔 重复';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  // The switcher's own command (`ADR-0083`): Mod+P.
  await page.keyboard.press('Meta+p');
  const field = page.getByLabel('跳转到文稿');
  await field.waitFor({ timeout: 15000 });

  /** What the switcher is offering right now. */
  const offered = async () => {
    const list = page.getByRole('list', { name: '文稿列表' });
    return (await list.count()) === 0
      ? []
      : (await list.locator('button').allInnerTexts()).map((text) => text.split('\n')[0] ?? '');
  };

  for (const query of [WITH_A_SPACE, NOTE]) {
    await field.fill('');
    await page.keyboard.type(query);
    await page.waitForTimeout(400);
    const rows = await offered();
    if (!rows.some((title) => title.includes(NOTE))) {
      throw new Error(`「${query}」没有找到 ${NOTE}：${JSON.stringify(rows)}`);
    }
    console.log(`「${query}」→ ${JSON.stringify(rows)}`);
  }
} finally {
  await browser.close();
}
