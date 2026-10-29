#!/usr/bin/env node
/**
 * Two rules about icons, measured where they are drawn (`§6`, `ADR-0232`).
 *
 * §6 states two things a browser can be asked about:
 *
 * > Lucide (ISC licence), line style, one global stroke width of **1.6px**
 * > applied in `app/styles/index.css` … a single rule keeps every icon
 * > consistent.
 * >
 * > Sizes: 16px inline with `text-label`, 18px for the compact bar, 12–13px
 * > for a mark inside a caption.
 *
 * The **stroke** rule is real and enforced: `svg.lucide { stroke-width: 1.6 }`
 * beats the stroke width a Lucide component is given, so a component that passes
 * `strokeWidth={2.25}` still draws at 1.6 (measured on every Lucide icon reachable
 * from the seven screens … and the marks that are not Lucide — the calendar
 * legend's hand-drawn tick — are outside the rule on purpose).
 *
 * The **sizes** the interface draws, measured: **16px** for a control's own icon,
 * **13px** for a mark inside the rail's 回看 card, **12px** for the capture row's
 * plus, **18px** for the compact bar, **14px** for icons beside `text-label` —
 * including every destination in the rail, whose word is that size (`ADR-0273`) —
 * and **10px** for the calendar legend's tick.
 *
 * So the probe holds what is decidable and prints the rest:
 *
 * 1. every Lucide icon renders at the global stroke width;
 * 2. every icon renders at one of the sizes the interface declares (this is what
 *    catches a one-off `size={17}`, which is how the two 15px slips existed);
 * 3. the distribution is printed, so a shift in the scheme is visible even when
 *    every individual size is legal.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/icon-style-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const ROUTES = ['/timeline', '/notes', '/tasks', '/review/time', '/review/organise', '/review/discover', '/settings'];

/** The stroke width §6 states, and the sizes the interface draws. */
const STROKE = '1.6px';
const SIZES = new Set([10, 12, 13, 14, 16, 18]);

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  const distribution = new Map();
  let lucide = 0;
  const wrongStroke = [];
  const oddSize = [];

  for (const route of ROUTES) {
    await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const icons = await page.evaluate(() => {
      const rows = [];
      for (const svg of document.querySelectorAll('svg')) {
        const rect = svg.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          continue;
        }
        const stroke = svg.querySelector('path, circle, line, rect, polyline, polygon, ellipse') ?? svg;
        rows.push({
          isLucide: svg.classList.contains('lucide'),
          size: Math.round(rect.width),
          strokeWidth: getComputedStyle(stroke).strokeWidth,
          host: (svg.closest('button, a[href], h1, h2, h3')?.getAttribute('aria-label') ??
            svg.closest('button, a[href]')?.textContent ??
            '').trim().slice(0, 20),
        });
      }
      return rows;
    });

    for (const icon of icons) {
      distribution.set(icon.size, (distribution.get(icon.size) ?? 0) + 1);
      if (icon.isLucide) {
        lucide += 1;
        if (icon.strokeWidth !== STROKE) {
          wrongStroke.push(`${route} ${icon.size}px stroke=${icon.strokeWidth} 「${icon.host}」`);
        }
      }
      if (!SIZES.has(icon.size)) {
        oddSize.push(`${route} ${icon.size}px 「${icon.host}」`);
      }
    }
  }

  if (wrongStroke.length > 0) {
    for (const row of wrongStroke.slice(0, 6)) {
      console.log(`    ✗ ${row}`);
    }
    throw new Error(`有 ${wrongStroke.length} 个 Lucide 图标没有画在全局的 ${STROKE} 上。`);
  }
  if (oddSize.length > 0) {
    for (const row of oddSize.slice(0, 6)) {
      console.log(`    ✗ ${row}`);
    }
    throw new Error(`有 ${oddSize.length} 个图标用了界面没有声明的尺寸。`);
  }

  console.log(`${lucide} 个 Lucide 图标都画在 ${STROKE} 上，尺寸都在声明的那几个里：`);
  console.log(
    [...distribution.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([size, count]) => `${size}px×${count}`)
      .join(' · '),
  );
} finally {
  await browser.close();
}
