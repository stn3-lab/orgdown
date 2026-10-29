#!/usr/bin/env node
/**
 * A note answers to the other names it declares (`F-OE-009` US4, `ADR-0196`).
 *
 * `ADR-0153` gave a written name one answer (an address, then a title). A name
 * that is not the title — the abbreviation somebody actually types, the English
 * name of a Chinese note — had no way in at all, so the answer is a line in the
 * note's own preamble: `#+ALIASES: SR, spaced repetition`.
 *
 * The probe walks the whole loop in a real browser: sets an alias on a note
 * through the row beside its title, writes `[[SR]]` into an entry on the
 * timeline, and follows the link — it must arrive at the note, not at a page
 * saying nobody has written anything called that.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/note-alias-probe.mjs --seed demo
 * ```
 */

import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The note that gains an alias, and the name it gains. */
const NOTE = '间隔重复';
const ALIAS = 'SR';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  /* Set the alias on the note's own page, where the title lives. */
  await page.goto(`${base}/notes/${encodeURIComponent(NOTE)}`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(1500);

  /*
   * The demo note may already answer to a name of its own, so the row is asked
   * for by what it is rather than by its empty state.
   */
  await page.getByRole('button', { name: /^(设置别名|别名：)/u }).click();
  const field = page.getByLabel('别名');
  await field.waitFor({ timeout: 15000 });
  await field.fill(ALIAS);
  await field.press('Enter');

  // The row says what the note answers to, and the file is what remembers it.
  await page.getByRole('button', { name: `别名：${ALIAS}` }).waitFor({ timeout: 15000 });

  /*
   * Leave through the sidebar rather than `page.goto`: the note page guards a
   * browser-level navigation while its editor holds a draft, and a probe that
   * navigated anyway would be measuring the guard.
   */
  await page.getByRole('link', { name: '随记' }).click();
  await page.waitForTimeout(1200);
  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.insertText(`看 [[${ALIAS}]] 里说的`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  /*
   * Follow it. A name nobody answers to would land on the note page's
   * 「还没有这篇文稿」 state, which is the failure this probe is about.
   */
  /*
   * Links inside a document are **buttons** carrying `data-org-link` (`ADR-0056`
   * finds them by that attribute rather than a handler passed through every
   * surface), and the attribute holds the *address* — the visible text is the
   * name somebody typed. So the link is found by what a reader sees, and the
   * address is read off it to check the resolution.
   */
  const link = page.getByRole('button', { name: ALIAS, exact: true }).last();
  await link.waitFor({ timeout: 15000 });
  const target = await link.getAttribute('data-org-link');
  await link.click();
  await page.waitForTimeout(1500);

  const heading = await page.getByRole('heading').first().innerText();
  if (!heading.includes(NOTE)) {
    throw new Error(`[[${ALIAS}]] 没有走到「${NOTE}」，而是到了：${heading}`);
  }
  if ((await page.locator('body').innerText()).includes('还没有这篇文稿')) {
    throw new Error(`[[${ALIAS}]] 被当成了一篇还没写的文稿`);
  }

  /* The two surfaces that find a note by name have to know the alias too. */
  await page.keyboard.press('Meta+p');
  const switcher = page.getByRole('dialog', { name: '跳到文稿' });
  await switcher.waitFor({ timeout: 15000 });
  await page.getByLabel('跳转到文稿').fill(ALIAS);
  const row = switcher.getByRole('button', { name: new RegExp(`${NOTE}.*${ALIAS}`, 'u') });
  await row.waitFor({ timeout: 15000 });
  const rowText = await row.innerText();
  await page.keyboard.press('Escape');

  /*
   * And the `[[` picker, which is where a link is written — back on the
   * timeline, because following the link above landed on the note.
   */
  await page.getByRole('link', { name: '随记' }).click();
  await page.waitForTimeout(1200);
  await page.getByLabel('写点什么').click();
  /*
   * Typed in two steps, the way a person does: the menu opens on `[[` and
   * narrows as the name arrives. (Inserting the whole `[[SR` in one go leaves
   * the list empty for a moment — the request for the notes is still in flight
   * — and a probe that raced that would be measuring its own timing.)
   */
  await page.keyboard.insertText('[[',);
  await page.waitForTimeout(800);
  await page.keyboard.insertText(ALIAS);
  await page.waitForTimeout(800);
  const picker = page.getByRole('list', { name: '链接到文稿' });
  await picker.waitFor({ timeout: 15000 });
  const offered = await picker.innerText();
  await page.keyboard.press('Escape');
  await page.getByLabel('写点什么').fill('');

  if (!offered.includes(NOTE) || !offered.includes(ALIAS)) {
    throw new Error(`[[${ALIAS} 的选择器没有给出「${NOTE}」并说明是别名：\n${offered}`);
  }

  console.log(`「${NOTE}」的别名栏现在写着：${ALIAS}`);
  console.log(`随记上写 [[${ALIAS}]] 里说的 → 链接指向 ${target} → 点开落在：${heading}`);
  console.log(`快速切换器里打 ${ALIAS}：${rowText.replace(/\s+/gu, ' ')}`);
  console.log(`[[]] 选择器里打 ${ALIAS}：${offered.replace(/\s+/gu, ' ').slice(0, 80)}`);
} finally {
  await browser.close();
}
