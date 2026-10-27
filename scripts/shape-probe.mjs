#!/usr/bin/env node
/**
 * Shape and elevation, as §5 states them and as the tokens draw them
 * (`ADR-0234`).
 *
 * §5 makes two claims a browser can check:
 *
 * > **Radius**: `rounded-card` (16px) for surfaces, `rounded-control` (10px)
 * > for inputs and buttons, `rounded-full` for pills and chips.
 * >
 * > **Elevation**: `shadow-card` lifts a card off the grouped background;
 * > `shadow-overlay` is for menus and dialogs only. In dark mode, elevation is a
 * > colour change, not a shadow.
 *
 * **Radius**: the interface draws five values, not three. Besides the declared
 * ones it draws **4px** (the shared inline-token class — a tag or a code span —
 * and the small text buttons like 「相关 N」) and **3px** (the 12×12 swatch in the
 * insights heatmap). So the probe holds the **closed set** rather than the
 * sentence: a sixth radius (Tailwind's `rounded-lg` is 8px, `rounded-md` 6px)
 * fails it by name, and the distribution is printed on every run.
 *
 * **Elevation**: the two modes are measured by toggling the `dark` class the way
 * the application does — a card's `box-shadow` is a real shadow on a light page
 * and `none` on a dark one, while the overlay keeps its shadow in both, because a
 * dialog floats above the page rather than sitting on it. That is what
 * `tokens.css` says in a comment where it defines them, and it is what this probe
 * holds.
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

const ROUTES = ['/', '/notes', '/tasks', '/calendar', '/review', '/insights'];

/** Every radius the interface draws, and what each one is for. */
const RADII = new Map([
  [3, 'the 12px swatch in the heatmap'],
  [4, 'an inline token (tag, code) or a small text button'],
  [10, 'rounded-control'],
  [16, 'rounded-card'],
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
      const card = document.querySelector('.shadow-card');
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
    throw new Error('浅色页面上卡片没有阴影：§5 说 shadow-card 把卡片从底色上抬起来。');
  }
  if (elevation.dark.card !== 'none') {
    throw new Error(`深色页面上卡片还在投阴影（${elevation.dark.card}）：§5 说深色里靠颜色分层，不靠阴影。`);
  }
  if (elevation.dark.overlayToken === '' || elevation.dark.overlayToken === 'none') {
    throw new Error('深色模式下覆盖层也没有阴影了：它悬在页面之上，和卡片不是同一件事。');
  }
  console.log(
    `高度：浅色卡片有阴影（${elevation.light.card.slice(0, 34)}…）· 深色卡片 none · ` +
      `覆盖层两种模式都有（${elevation.dark.overlayToken.slice(0, 30)}…）`,
  );
} finally {
  await browser.close();
}
