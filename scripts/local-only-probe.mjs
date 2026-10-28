#!/usr/bin/env node
/**
 * Nothing leaves the machine unless somebody asked (`ADR-0002`, `ADR-0036`).
 *
 * The application's own entry file states it as a design decision:
 *
 * > No web fonts: the interface uses the system stack … That keeps the app
 * > local-first — **no third-party request on load** — and matches the reference
 * > interface, which is set in the system font.
 *
 * A promise like that breaks silently and in the worst possible way: a font
 * import, an analytics snippet, a CDN link for an icon set — each one works
 * perfectly, and each one tells somebody else's server that this workspace was
 * opened. Nothing in the gate was watching the network.
 *
 * So the probe watches **every request** the page makes while it walks the six
 * screens, opens a note and a task list, hovers an entry card, opens the quick
 * switcher and opens the chat panel — and requires every one of them to be
 * same-origin (`blob:` and `data:` are the page's own bytes, not the network).
 *
 * The line it draws is the one the product draws: an address the **reader**
 * acts on (a video they press play on, a link they ask the title of) may leave;
 * opening a document may not.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/local-only-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const appOrigin = new URL(base).origin;
const ROUTES = ['/', '/notes', '/tasks', '/review/time', '/review/organise', '/review/discover', '/settings'];

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** Every origin the page talked to, with one example each. */
const origins = new Map();
let requests = 0;

page.on('request', (request) => {
  const url = new URL(request.url());
  if (url.protocol === 'blob:' || url.protocol === 'data:' || url.protocol === 'about:') {
    return;
  }
  requests += 1;
  const origin = `${url.protocol}//${url.host}`;
  if (!origins.has(origin)) {
    origins.set(origin, request.url().slice(0, 90));
  }
});

try {
  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);
  }

  /* A note, the way a reader opens one — and the editor that comes with it. */
  await page.goto(`${base}/notes/%E9%97%B4%E9%9A%94%E9%87%8D%E5%A4%8D`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);

  /* A few things a reader does without leaving the workspace. */
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  const card = page.locator('[data-entry-id]').first();
  if ((await card.count()) > 0) {
    await card.hover();
    await page.waitForTimeout(400);
  }
  await page.keyboard.press('Meta+P');
  await page.waitForTimeout(700);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Meta+I');
  await page.waitForTimeout(900);

  const foreign = [...origins.keys()].filter((origin) => origin !== appOrigin);
  if (foreign.length > 0) {
    for (const origin of foreign) {
      console.log(`    ✗ ${origin}  e.g. ${origins.get(origin)}`);
    }
    throw new Error(`${foreign.length} 个不是本机的来源被请求了：打开一次工作区不该告诉别人。`);
  }
  console.log(
    `${requests} 个请求，全部来自这一台机器（${appOrigin}）：七个路由 + 一篇文稿 + 悬停条目 + 切换器 + 对话面板`,
  );
} finally {
  await browser.close();
}
