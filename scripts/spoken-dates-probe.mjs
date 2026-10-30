#!/usr/bin/env node
/**
 * The ISO spelling is a file name, not a label (`§9`, `ADR-0229`).
 *
 * The rule is three sentences long and this is the first of them:
 *
 * > Dates are written as they are spoken: `2026年9月7日 周一` in a heading,
 * > `9月7日 19:59` on a card. **The ISO spelling is a file name, not a label.**
 *
 * It is a rule that breaks invisibly. `2026-09-17 · 一段摘录` reads perfectly
 * well — it is only wrong next to the same page saying `9月17日` somewhere else,
 * and nobody looks at both at once. That is how it survived: the insights page's
 * 「还没有名字的主题」 printed the day of every piece of evidence as `2026-09-17`
 * while the 「值得重温」 card right beside it used the spoken form.
 *
 * The probe walks the six screens, collects every visible text node holding an
 * ISO date, and subtracts the places an ISO date is *correct*:
 *
 * * **the editor** (`.cm-editor`): it shows the file, and the author may have
 *   typed a timestamp there;
 * * **rendered Org text** (`[class*="font-content"]`: `font-content` for the
 *   interface's face, `font-content-serif` for a document's): the author's own
 *   words, previewed;
 * * **a preview of the author's words** (`line-clamp`): same thing, clipped;
 * * **a path** (`journal/…`, `notes/…`, a name ending in `.org`/`.md`/`.zip`):
 *   a file name, which is what §9 says the ISO spelling is for.
 *
 * What is left has to be zero.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/spoken-dates-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const ROUTES = ['/timeline', '/notes', '/tasks', '/insight', '/settings'];

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  let total = 0;
  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);

    const spills = await page.evaluate(() => {
      const found = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = (node.textContent ?? '').trim();
        const element = node.parentElement;
        if (element === null || !/\d{4}-\d{2}-\d{2}/.test(text)) {
          continue;
        }
        if (
          element.closest(
            '[aria-hidden="true"], code, pre, .cm-editor, [class*="font-content"], [class*="line-clamp"]',
          ) !== null
        ) {
          continue;
        }
        // A path is where the ISO spelling belongs.
        if (/(journal|notes)\//.test(text) || /\.(org|md|zip|csv)\b/.test(text)) {
          continue;
        }
        found.push({
          text: text.slice(0, 60),
          className: (element.className ?? '').toString().slice(0, 50),
        });
      }
      return found;
    });

    total += spills.length;
    if (spills.length > 0) {
      for (const spill of spills.slice(0, 5)) {
        console.log(`    ✗ ${route}「${spill.text}」 ${spill.className}`);
      }
      throw new Error(`${route}：有 ${spills.length} 处 ISO 日期出现在标签里（§9：ISO 是文件名，不是标签）。`);
    }
    console.log(`${route.padEnd(11)} ✓ 标签里没有 ISO 日期`);
  }
  console.log(`六个路由一共 ${total} 处 ISO 日期漏进标签`);
} finally {
  await browser.close();
}
