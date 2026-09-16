#!/usr/bin/env node
/**
 * A URL typed as itself is a link (`F-OE-006`, `ADR-0211`).
 *
 * The reading surface used to draw a pasted address as words: Org has one way of
 * writing a link, and turning every address in prose into something pressable
 * was recorded as "a change to what a sentence contains, which is its own
 * decision" (`OrgText.test.tsx`, `F-OE-006`'s 尚未实现 list). Org itself makes
 * plain links links (measured on 31.1), and pasting a URL into a note and having
 * to wrap it by hand is the annoyance that decision bought.
 *
 * The probe writes a sentence with an address in it and reads the card: the
 * address must be a link that goes to the address, **the sentence's own comma
 * and words must still be there**, and pressing it must open a new page at that
 * address. The comma is half the measurement — a renderer that swallowed it
 * while making the link would look correct until somebody read the sentence.
 *
 * It also writes a `mailto:` in a sentence (`ADR-0215`): Org's plain links
 * include the scheme and this application can open it, so it must be a link —
 * checked by its `href` rather than by pressing it, because pressing a `mailto:`
 * hands the address to a mail program, which is not something a probe can watch.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/bare-link-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/**
 * The address, and the sentence around it.
 *
 * The address is the application's own server, because the probe checks where
 * the new page *went*: an address on the open web would make that check depend
 * on somebody else's machine answering.
 */
const URL = `${base}/notes`;
const SENTENCE = `看这个 ${URL}, 很有意思`;
/** And a `mailto:` in the same sentence, checked without pressing it. */
const MAIL = 'mailto:me@example.com';

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  const composer = page.getByLabel('写点什么');
  await composer.click();
  await page.keyboard.type(SENTENCE);
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type(`写信：${MAIL}, 也行`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);

  const card = page.locator('[data-entry-id]', { hasText: URL }).last();
  await card.waitFor({ timeout: 20000 });
  const link = card.getByRole('link', { name: URL });

  if ((await link.count()) !== 1) {
    throw new Error(`卡片里的地址不是一个链接：\n${await card.innerText()}`);
  }
  if ((await link.getAttribute('href')) !== URL) {
    throw new Error(`链接指向的不是那个地址：${await link.getAttribute('href')}`);
  }
  /* The sentence is still a sentence: the comma and the words after it. */
  const text = await card.innerText();
  if (!text.includes(`, 很有意思`)) {
    throw new Error(`句子被改动了（逗号或后面的字没了）：\n${text}`);
  }

  /* And it goes somewhere: a new page at that address. */
  const [opened] = await Promise.all([
    page.waitForEvent('popup', { timeout: 15000 }),
    link.click(),
  ]);
  await opened.waitForURL(URL, { timeout: 20000 });
  if (opened.url() !== URL) {
    throw new Error(`点开之后打开的地址是 ${opened.url()}`);
  }
  await opened.close();

  const mail = card.getByRole('link', { name: MAIL, exact: true });
  if ((await mail.count()) !== 1 || (await mail.getAttribute('href')) !== MAIL) {
    throw new Error(`mailto: 没有成为可点的链接：\n${await card.innerText()}`);
  }
  if (!(await card.innerText()).includes(', 也行')) {
    throw new Error('mailto: 那句话被改动了');
  }

  console.log(`卡片里的地址是可点的链接，href 就是 ${URL}`);
  console.log(`${MAIL} 也是链接（不按它：按下去是交给邮件程序，探针看不见）`);
  console.log('句子的逗号与后面的字还在，点开在新页面打开同一个地址');
} finally {
  await browser.close();
}
