#!/usr/bin/env node
/**
 * The accessibility promises the design system states, measured (`§8`).
 *
 * Four of them are in one place, in one list, and each one is checkable:
 *
 * * *"A checkbox is a real `<input>` with an accessible name."*
 * * *"Where you are within a set of things is stated, not only drawn: one row of
 *   a note's outline carries `aria-current="location"` … and a destination in the
 *   rail carries `page`."*
 * * *"Focus order follows reading order."*
 * * and the thing that makes the first one matter — **every** control has a name
 *   a reader can be told, which for an icon button can only come from an
 *   attribute.
 *
 * So the probe walks the six screens and asks four questions of each:
 *
 * 1. **every visible control has an accessible name** — `aria-label`,
 *    `aria-labelledby`, `title`, its own text, `alt` or a placeholder;
 * 2. **enabled button-like controls use the hand cursor**;
 * 3. **the tab sequence follows the document** — Tab is pressed down the screen
 *    (until the browser begins a second cycle) and the order the stops arrive
 *    in is compared with the elements' order in the DOM, which is what "reading
 *    order" means to a keyboard;
 * 4. **the rail says where you are** — the destination for this route carries
 *    `aria-current="page"`, and on a note the outline carries
 *    `aria-current="location"`.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/accessible-controls-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** Each route, and the destination in the rail that should say "you are here". */
const ROUTES = [
  { route: '/timeline', destination: '随记' },
  { route: '/notes', destination: '文稿' },
  { route: '/tasks', destination: '待办' },
  // 光阴 and its calendar are one page, so the card says where the reader is.
  { route: '/insight', destination: '光阴' },
  { route: '/settings', destination: '设置' },
];

/** How many tab stops are walked on each screen. */
const STOPS = 14;

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  for (const { route, destination } of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);

    /* 1. Every control can be named. */
    const nameless = await page.evaluate(() => {
      const out = [];
      const selectors = 'button, [role="button"], input, select, textarea, a[href], summary';
      for (const element of document.querySelectorAll(selectors)) {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          continue;
        }
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') {
          continue;
        }
        if (element.closest('[aria-hidden="true"]') !== null) {
          continue;
        }
        const labelledBy = element.getAttribute('aria-labelledby') ?? '';
        // A control inside a <label>, or one a <label for> points at, takes its
        // name from that label — the same rule a screen reader applies.
        const wrapped = element instanceof HTMLInputElement && (element.labels?.length ?? 0) > 0;
        const named =
          wrapped ||
          (element.getAttribute('aria-label') ?? '').trim() !== '' ||
          (labelledBy !== '' && document.getElementById(labelledBy) !== null) ||
          (element.getAttribute('title') ?? '').trim() !== '' ||
          (element.textContent ?? '').trim() !== '' ||
          (element.getAttribute('alt') ?? '').trim() !== '' ||
          (element.getAttribute('placeholder') ?? '').trim() !== '';
        if (!named) {
          out.push(`${element.tagName.toLowerCase()}.${(element.className ?? '').toString().slice(0, 40)}`);
        }
      }
      return out;
    });
    if (nameless.length > 0) {
      throw new Error(`${route}：有 ${nameless.length} 个控件没有可访问名字：${nameless.join('、')}`);
    }

    /* 2. Enabled controls that behave like buttons show the hand cursor. */
    const missingPointer = await page.evaluate(() => {
      const out = [];
      for (const element of document.querySelectorAll('button, [role="button"], summary')) {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const hasExplicitCursor =
          element.hasAttribute('style') &&
          element.style.cursor !== '';
        const hasCursorUtility = [...element.classList].some((name) => name.startsWith('cursor-'));
        const disabled =
          element.hasAttribute('disabled') ||
          element.getAttribute('aria-disabled') === 'true' ||
          element.closest('[aria-disabled="true"]') !== null;
        if (
          disabled ||
          hasExplicitCursor ||
          hasCursorUtility ||
          rect.width === 0 ||
          rect.height === 0 ||
          style.display === 'none' ||
          style.visibility === 'hidden'
        ) {
          continue;
        }
        if (style.cursor !== 'pointer') {
          out.push(
            `${element.tagName.toLowerCase()}.${(element.className ?? '').toString().slice(0, 40)}`,
          );
        }
      }
      return out;
    });
    if (missingPointer.length > 0) {
      throw new Error(
        `${route}：有 ${missingPointer.length} 个可点击控件没有手形光标：${missingPointer.join('、')}`,
      );
    }

    /* 3. The tab order follows the document. */
    const documentOrder = await page.evaluate(() => {
      const rows = [];
      const all = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')];
      for (const [index, element] of all.entries()) {
        element.dataset.probeOrder = String(index);
        const style = getComputedStyle(element);
        const tabbable =
          element.getAttribute('tabindex') !== '-1' &&
          !element.hasAttribute('disabled') &&
          style.display !== 'none' &&
          style.visibility !== 'hidden';
        if (tabbable) {
          rows.push(index);
        }
      }
      return rows;
    });

    // Somewhere neutral, so the walk starts from the top of the document.
    await page.locator('body').click({ position: { x: 5, y: 300 } });
    const stops = [];
    const seen = new Set();
    for (let step = 0; step < Math.min(STOPS, documentOrder.length); step += 1) {
      await page.keyboard.press('Tab');
      const order = await page.evaluate(() => {
        const element = document.activeElement;
        return element === null || element === document.body
          ? null
          : (element.dataset.probeOrder ?? null);
      });
      if (order === null) {
        break;
      }
      /*
       * A short page reaches its last control before the budget is spent, and
       * the browser wraps to the first one. That is a cycle, not a control read
       * out of order — the question is whether the first pass followed the
       * document, so the walk ends where the sequence starts repeating.
       */
      if (seen.has(order)) {
        break;
      }
      seen.add(order);
      stops.push(Number(order));
    }
    let furthest = -1;
    const inversions = stops.filter((order) => {
      const backwards = order < furthest;
      furthest = Math.max(furthest, order);
      return backwards;
    });
    if (inversions.length > 0) {
      throw new Error(`${route}：Tab 顺序与文档顺序有 ${inversions.length} 处逆序（读屏与键盘的"读的顺序"不一致）。`);
    }

    /* 4. The rail says where the reader is. */
    const current = await page
      .locator(`a[aria-current="page"]`)
      .allTextContents()
      .catch(() => []);
    const onRail = current.some((text) => text.includes(destination));
    if (!onRail) {
      throw new Error(`${route}：轨道里没有一项写着 aria-current="page" 且名字是「${destination}」（现在读到 ${JSON.stringify(current)}）。`);
    }

    console.log(`${route.padEnd(11)} ✓ 控件都有名字与手形光标 · Tab 与文档同序（${stops.length} 步）· 轨道标着「${destination}」`);
  }

  /* 4. A note's outline states the current location. */
  await page.goto(`${base}/notes/%E9%97%B4%E9%9A%94%E9%87%8D%E5%A4%8D`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  const located = await page.locator('[aria-current="location"]').count();
  if (located === 0) {
    throw new Error('文稿页的大纲里没有一行写着 aria-current="location"：读到哪里没有被说出来。');
  }
  console.log(`文稿大纲    ✓ ${located} 行标着 aria-current="location"`);
} finally {
  await browser.close();
}
