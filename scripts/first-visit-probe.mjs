#!/usr/bin/env node
/**
 * The first time somebody opens the application (`F5`, `ADR-0181`).
 *
 * Every dataset the other probes use is a workspace somebody has written in — the
 * demo, the corpus, whatever a `/tmp` probe builds — so the state a new user
 * actually meets had never been looked at. This one runs against the browser
 * carrier **without a seed**: an empty workspace is what the app starts with, and
 * whatever it says here is what it says on the first visit.
 *
 * It fails on the two things an empty workspace must not do: leave a page with
 * nothing to read or nothing to press, and say something that is only true of a
 * workspace with writing in it. The second is not hypothetical — the review page
 * told a brand-new user that every one of their zero records had a home.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/first-visit-probe.mjs
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const ROUTES = ['/', '/notes', '/tasks', '/review/time', '/review/organise', '/review/discover', '/settings'];

/** Sentences that are only true once something has been written. */
const MUST_NOT_APPEAR = [
  // Nothing has been recorded, so nothing can have a home.
  { route: '/review/time', text: '每一条记录都有了去处' },
  // The suggestions are a section of that very list, and there is nothing in it.
  { route: '/tasks', text: '从下面的建议里挑几条' },
];

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
try {
  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);

    const found = await page.evaluate(() => {
      const main = document.querySelector('main') ?? document.body;
      const text = (main.textContent ?? '').replace(/\s+/gu, ' ').trim();
      const controls = [...main.querySelectorAll('button, a[href], input, textarea')].filter(
        (element) => {
          const box = element.getBoundingClientRect();
          return box.width > 0 && box.height > 0;
        },
      );
      return { text, controls: controls.length };
    });

    /*
     * "Nothing to read" and "nothing to press" are the two ways a first visit
     * ends: a blank page is not a state, it is a dead end.
     */
    if (found.text.length < 20) {
      throw new Error(`${route}：空工作区里几乎没有字（${found.text.length} 字）`);
    }
    if (found.controls === 0) {
      throw new Error(`${route}：空工作区里没有任何可以点的东西`);
    }
    for (const rule of MUST_NOT_APPEAR.filter((candidate) => candidate.route === route)) {
      if (found.text.includes(rule.text)) {
        throw new Error(`${route}：空工作区里说了「${rule.text}」`);
      }
    }

    console.log(`${route}：${found.text.length} 字、${found.controls} 个可点控件 · ${found.text.slice(0, 46)}…`);
  }
} finally {
  await browser.close();
}
