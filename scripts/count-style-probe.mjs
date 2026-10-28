#!/usr/bin/env node
/**
 * A count does not jitter (`§9`, `ADR-0230`).
 *
 * The design system's second rule about words is about numbers:
 *
 * > **Counts** are `text-label` with `tabular-nums`, and never a sentence.
 *
 * The reason is in the second half of the token name: proportional digits have
 * different widths, so a number that changes in place — `5 篇` becoming `12 篇`
 * as a filter is applied — makes everything beside it move. `tabular-nums` is
 * what the interface says instead of jittering, and it is invisible when it is
 * missing until somebody watches a number change.
 *
 * So the probe walks the six screens, finds every element whose **whole** text is
 * a count (a number, optionally `4 / 5`, optionally a unit — 篇、条、个、天、
 * 小时、分钟、项、次、张、位), and requires `font-variant-numeric: tabular-nums`
 * on it. The author's own writing, the editor and clipped previews are not
 * counted: a number inside a sentence is prose, and prose is not a count label.
 *
 * It writes nothing: a count with a unit beside it is fixed with `tabular-nums`,
 * and the run prints how many counts each screen has, so a screen that suddenly
 * has none is visible rather than silently passing.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/count-style-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const ROUTES = ['/timeline', '/notes', '/tasks', '/review/time', '/review/organise', '/review/discover', '/settings'];

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);

    const measured = await page.evaluate(() => {
      const counts = [];
      const jittering = [];
      const isCount = /^\s*\d+(\s*[/／·:：]\s*\d+)?\s*(篇|条|个|天|小时|分钟|项|次|张|位)?\s*$/u;

      for (const element of document.querySelectorAll('span, p, div, button, a, h1, h2, h3, dd')) {
        // Only the element that *is* the count, not the one that contains it.
        if (element.children.length > 0) {
          continue;
        }
        const text = (element.textContent ?? '').trim();
        if (!isCount.test(text)) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          continue;
        }
        if (
          element.closest('[aria-hidden="true"], code, pre, .cm-editor, .font-content, [class*="line-clamp"]') !==
          null
        ) {
          continue;
        }

        counts.push(text);
        const style = getComputedStyle(element);
        if (!style.fontVariantNumeric.includes('tabular-nums')) {
          jittering.push({ text, className: (element.className ?? '').toString().slice(0, 50) });
        }
      }
      return { counts, jittering };
    });

    if (measured.jittering.length > 0) {
      for (const row of measured.jittering) {
        console.log(`    ✗ ${route}「${row.text}」 ${row.className}`);
      }
      throw new Error(
        `${route}：有 ${measured.jittering.length} 个计数没有 tabular-nums（§9：数字会抖动）。`,
      );
    }
    console.log(`${route.padEnd(11)} ✓ ${measured.counts.length} 个计数都用了 tabular-nums`);
  }
} finally {
  await browser.close();
}
