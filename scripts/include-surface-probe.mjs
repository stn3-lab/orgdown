#!/usr/bin/env node
/**
 * `#+INCLUDE:` on the surfaces that read a document (`F-OE-006` US5).
 *
 * The editor draws the directive and the passage under it (`ADR-0168`). The
 * surfaces that are not the editor did not, and an entry that quotes another
 * file read out the directive instead of the writing — on the surface a reader
 * passes by most often. `ADR-0168` §4 listed them; this probe is the list, run:
 *
 * * a **timeline entry card** — does it draw the passage, and name its source;
 * * the entry's **own checkbox** — is it still ticking *its* line, the one after
 *   the directive (this is the offset a document drawn in pieces has to add),
 *   and does that tick survive a reload (so it was written to the file);
 * * a **hover preview** of that entry — does it show the passage, or the line
 *   that asked for it.
 *
 * Run it through the host, which starts the application and sets `ORG_BASE`:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/include-surface-probe.mjs --seed demo
 * ```
 *
 * It needs `--seed demo`: the directive it writes points at
 * `notes/间隔重复.org`, which is part of the shipped dataset.
 */

import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/**
 * Writes one entry into the composer at the top of the timeline.
 *
 * Enter commits and Shift+Enter adds a line, which is how the composer is meant
 * to be used (`F-CI-001`).
 *
 * @param page - The page.
 * @param lines - The lines of the entry.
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

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);

  await capture(page, ['#+INCLUDE: "notes/间隔重复.org"', '- [ ] 之后的事']);

  /* The stream reads forward (`ADR-0272`), so what was just written is last. */
  const card = page.locator('[data-entry-id]', { hasText: '之后的事' }).last();
  const cardText = await card.innerText();
  if (!cardText.includes('忘记不是失败')) {
    throw new Error(`the card did not draw the passage:\n${cardText}`);
  }
  const source = card.getByRole('link', { name: 'notes/间隔重复.org' });
  const href = await source.getAttribute('href');
  if (href !== '/notes/%E9%97%B4%E9%9A%94%E9%87%8D%E5%A4%8D') {
    throw new Error(`the card did not name the source note: ${href}`);
  }
  /*
   * The directive is structure on a reading surface (`ADR-0144`'s preview rule,
   * `ADR-0173` §4): the frame's own `来自 …` line says where the text came from.
   */
  if (cardText.includes('#+INCLUDE')) {
    throw new Error(`the card drew the directive as prose:\n${cardText}`);
  }

  const own = card.getByRole('checkbox', { name: '切换任务状态' });
  const count = await own.count();
  if (count !== 1) {
    throw new Error(`expected exactly one checkbox on the card, found ${count}`);
  }
  await own.click();
  await page.waitForTimeout(700);
  if (!(await own.isChecked())) {
    throw new Error('ticking the entry’s own checkbox did not tick its own line');
  }
  const afterToggle = await card.innerText();
  if (!afterToggle.includes('之后的事') || !afterToggle.includes('忘记不是失败')) {
    throw new Error(`half the card went missing after a tick:\n${afterToggle}`);
  }

  /*
   * Reloaded, not remembered: the tick is evidence about the file, and a
   * renderer that kept it in memory would pass the check above and fail here.
   */
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  const reloaded = page.locator('[data-entry-id]', { hasText: '之后的事' }).last();
  if (!(await reloaded.getByRole('checkbox', { name: '切换任务状态' }).isChecked())) {
    throw new Error('the tick was gone after a reload: it was not written to that line');
  }

  const id = await reloaded.getAttribute('data-entry-id');
  await capture(page, [`见 [[orgdown://journal/${id}]] 这一条`]);

  /*
   * A link in the text is a `button` (the card is one too), so it is found by
   * the attribute the preview layer itself reads (`ADR-0056`).
   */
  const link = page.locator('[data-entry-id]', { hasText: '这一条' }).last().locator('[data-org-link]');
  /*
   * Settle first: a hover that scrolls the card into view in the same gesture
   * leaves the pointer on whatever slid under it, and the preview that needs
   * 260 ms of stillness never arrives.
   */
  await link.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.mouse.move(4, 4);
  await page.waitForTimeout(150);
  const linkBox = await link.boundingBox();
  if (linkBox === null) {
    throw new Error('the entry’s link has no box to point at');
  }
  await page.mouse.move(linkBox.x + linkBox.width / 2, linkBox.y + linkBox.height / 2, {
    steps: 4,
  });
  await page.waitForTimeout(1200);
  const previewText = await page.locator('[data-org-preview]').innerText();
  if (!previewText.includes('忘记不是失败')) {
    throw new Error(`the preview did not draw the passage:\n${previewText}`);
  }
  /*
   * The line may appear **once**: it is the entry's first line, and a preview's
   * title is that line as written (`ADR-0173` §3). Twice would mean the body
   * quoted the file *and* printed the directive.
   */
  const directives = previewText.split('#+INCLUDE').length - 1;
  if (directives > 1) {
    throw new Error(`the preview's body still carries the directive:\n${previewText}`);
  }

  console.log('entry card: draws the passage, names its source, and its own checkbox ticks its own line (still there after a reload)');
  console.log(`hover preview: ${previewText.replace(/\n/gu, ' / ')}`);
} finally {
  await browser.close();
}
