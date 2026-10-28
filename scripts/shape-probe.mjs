#!/usr/bin/env node
/**
 * Shape and elevation, as §5 states them and as the tokens draw them
 * (`ADR-0234`).
 *
 * §5 makes two claims a browser can check:
 *
 * > **Radius**: `rounded-card` (13px) for panels and pickable objects,
 * > `rounded-control` (8px) for inputs and buttons, `rounded-full` for pills.
 * >
 * > **Elevation**: the work card casts a light ambient shadow; a material card
 * > one hairline of shadow; overlays are the only really raised thing. In dark
 * > mode the work card keeps a hairline ring instead of a drop shadow.
 *
 * **Radius**: Mist draws a closed set — **1px** (the bars in the rail's week
 * card), **3px** (heatmap swatches and inline tags), **8px** (controls), **12px**
 * (overlays and menus), **13px** (panels and material cards), **18px** (the work
 * card), **26px** (the shell and the drawer) and **full**. A value outside it
 * fails the probe by name, and the distribution is printed on every run.
 *
 * **Elevation**: the two modes are measured by toggling the `dark` class the way
 * the application does — the work card's `box-shadow` carries a real shadow on a
 * light page and a hairline inset ring on a dark one, while the overlay keeps its
 * shadow in both, because a dialog floats above the page rather than sitting on
 * it.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/shape-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const ROUTES = ['/timeline', '/notes', '/tasks', '/review/time', '/review/organise', '/review/discover', '/settings'];

/** Every radius the interface draws, and what each one is for. */
const RADII = new Map([
  [1, 'a bar in the rail’s week card'],
  [3, 'a heatmap swatch or an inline tag'],
  [8, 'rounded-control — inputs, buttons, rows'],
  [12, 'an overlay, menu or the week card'],
  [13, 'rounded-card — a material card or panel'],
  [18, 'the work card'],
  [26, 'the shell and the drawer'],
]);

/** Anything at or above this is a pill. */
const FULL = 9999;

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  const distribution = new Map();
  const odd = [];

  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const shapes = await page.evaluate(() => {
      const rows = [];
      for (const element of document.querySelectorAll('div, button, a, span, input, li, section, aside, header, nav')) {
        const rect = element.getBoundingClientRect();
        if (rect.width < 8 || rect.height < 8) {
          continue;
        }
        const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius);
        if (radius === 0 || Number.isNaN(radius)) {
          continue;
        }
        rows.push({
          radius,
          what: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 20),
          className: (element.className ?? '').toString().slice(0, 44),
        });
      }
      return rows;
    });

    for (const shape of shapes) {
      const key = shape.radius >= FULL ? 'full' : String(Math.round(shape.radius));
      distribution.set(key, (distribution.get(key) ?? 0) + 1);
      if (shape.radius < FULL && !RADII.has(Math.round(shape.radius))) {
        odd.push(
          `${route} ${Math.round(shape.radius)}px 「${shape.what}」 ${shape.className}`,
        );
      }
    }
  }

  if (odd.length > 0) {
    for (const row of odd.slice(0, 8)) {
      console.log(`    ✗ ${row}`);
    }
    throw new Error(`有 ${odd.length} 个元素的圆角不在界面用的那几个里。`);
  }
  console.log(
    `圆角都在用着的几个里：${[...distribution.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([radius, count]) => `${radius}×${count}`)
      .join(' · ')}`,
  );

  /* Elevation, in both modes, by toggling the class the application toggles. */
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const elevation = await page.evaluate(() => {
    const read = () => {
      const card = document.querySelector('main');
      const root = getComputedStyle(document.documentElement);
      return {
        card: card === null ? null : getComputedStyle(card).boxShadow,
        overlayToken: root.getPropertyValue('--app-shadow-overlay').trim(),
      };
    };
    document.documentElement.classList.remove('dark');
    const light = read();
    document.documentElement.classList.add('dark');
    const dark = read();
    return { light, dark };
  });

  if (elevation.light.card === null) {
    throw new Error('文稿列表里没有 .shadow-card 可以量——这一半量不到东西。');
  }
  if (elevation.light.card === 'none') {
    throw new Error('浅色页面上工作卡没有阴影：Mist 的工作卡靠一层环境阴影离开舞台。');
  }
  if (!elevation.dark.card.includes('inset')) {
    throw new Error(`深色页面上工作卡没有细线内描边（${elevation.dark.card}）：Mist 在深色里用线分层。`);
  }
  if (elevation.dark.overlayToken === '' || elevation.dark.overlayToken === 'none') {
    throw new Error('深色模式下覆盖层也没有阴影了：它悬在页面之上，和卡片不是同一件事。');
  }
  console.log(
    `高度：浅色卡片有阴影（${elevation.light.card.slice(0, 34)}…）· 深色卡片内描边 · ` +
      `覆盖层两种模式都有（${elevation.dark.overlayToken.slice(0, 30)}…）`,
  );
} finally {
  await browser.close();
}
