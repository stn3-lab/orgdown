#!/usr/bin/env node
/**
 * What a screen says when there is nothing yet (`§9`, `ADR-0231`).
 *
 * The third rule about words is the shortest:
 *
 * > **Empty states** say what to do next, in `text-secondary`, in one line.
 *
 * The first half — *what to do next* — is held by `first-visit-probe.mjs`, which
 * runs against an empty workspace and fails when a page has nothing to read or
 * nothing to press. What had never been measured is the **level**: an empty state
 * is something the reader is meant to read, and the interface has three levels
 * of text, so "one level quieter than the others" is a mistake that looks like
 * taste.
 *
 * Which is what had happened: on the notes page the sentence
 * 「还没有文稿。写个标题回车就能开始…」 was drawn in `text-text-disabled` — the
 * level §9 reserves for what is not meant to be read — while the same sentence on
 * the four other screens that have one used `text-text-secondary`.
 *
 * The probe runs against the **empty carrier** (`node scripts/ui-probe.mjs
 * scripts/empty-state-probe.mjs`, with no `--seed`: an empty workspace is what a
 * new user meets) and checks every sentence the interface writes for that state.
 * It finds them the way a reader does — the sentence begins with 「还没有」 — and
 * requires of each: the colour is the `text-secondary` token (not the disabled
 * one, not the primary one), and it is **one line** at a desk width.
 *
 * It prints what it measured on every screen, so a screen that stops having an
 * empty state is visible rather than silently passing.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/empty-state-probe.mjs
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const ROUTES = ['/', '/notes', '/tasks', '/review/time', '/review/organise', '/review/discover', '/settings'];

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  let seen = 0;
  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);

    const measured = await page.evaluate(() => {
      const rows = [];
      const main = document.querySelector('main') ?? document.body;
      for (const element of main.querySelectorAll('p, span, div')) {
        if (element.children.length > 0) {
          continue;
        }
        const text = (element.textContent ?? '').trim();
        // The sentence this interface writes when there is nothing yet.
        if (!text.startsWith('还没有') && !text.includes('还没有安排')) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          continue;
        }
        if (element.closest('[aria-hidden="true"]') !== null) {
          continue;
        }
        const style = getComputedStyle(element);
        const lineHeight = Number.parseFloat(style.lineHeight);
        rows.push({
          text: text.slice(0, 40),
          className: (element.className ?? '').toString().slice(0, 48),
          colour: style.color,
          lines: lineHeight > 0 ? Math.round(rect.height / lineHeight) : 1,
        });
      }
      return rows;
    });

    if (measured.length === 0) {
      console.log(`${route.padEnd(11)} · 这一屏没有「还没有…」的句子`);
      continue;
    }

    for (const row of measured) {
      seen += 1;
      /*
       * The theme's own values, read from a known element rather than written
       * here: `text-secondary` is whatever the tokens say it is, and a probe
       * that hard-coded a colour would fail on the next theme change.
       */
      const expected = await page.evaluate(() => {
        const sample = document.createElement('span');
        sample.className = 'text-text-secondary';
        const host = document.querySelector('main') ?? document.body;
        host.appendChild(sample);
        const colour = getComputedStyle(sample).color;
        sample.remove();
        return colour;
      });
      if (row.colour !== expected) {
        throw new Error(
          `${route}：空状态「${row.text}」用的是 ${row.colour}，而 §9 说用 text-secondary（${expected}）。`,
        );
      }
      if (row.lines > 1) {
        throw new Error(`${route}：空状态「${row.text}」在桌面上占了 ${row.lines} 行，而 §9 说一行。`);
      }
      console.log(`${route.padEnd(11)} ✓ 一行 · text-secondary ·「${row.text}」`);
    }
  }
  console.log(`六屏一共 ${seen} 句空状态`);
} finally {
  await browser.close();
}
