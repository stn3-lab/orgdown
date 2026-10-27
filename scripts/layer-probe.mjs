#!/usr/bin/env node
/**
 * The strip that says "this is demo data", and the surfaces that stick here.
 *
 * `docs/design-system.md` §5 has the rule: **the strip belongs to the page, not
 * to the window's lid** — it scrolls away rather than sticking, because the top
 * rows of this shell already belong to things that stick (a page's own header,
 * the task panel's), and a strip that claimed them covered their controls.
 *
 * Measured, not argued: with the task panel open and the content column scrolled,
 * the strip's reset button used to sit exactly over the panel's close button (the
 * panel sticks to the same rows, four layers below). This probe scrolls and then
 * asks the browser who the pointer reaches — the only question that settles it.
 *
 * Run it through the host, which starts the application and sets `ORG_BASE`:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/layer-probe.mjs --seed demo
 * ```
 *
 * It needs a dataset (`--seed demo`): the strip only exists when the workspace is
 * a copy, and a strip that is not there is not a rule that is being kept. The
 * chat panel is the other surface with this shape and is not swept here — it
 * needs a running agent before it can be opened, which is a probe of its own.
 */

import { openPage } from './lib/browser.mjs';

/**
 * The screens with something that sticks, and the control that must stay
 * reachable on each.
 *
 * `close` is read through the surface's own accessibility, so a rename in the
 * component shows up here rather than passing silently.
 */
const SURFACES = [
  {
    name: '待办详情（/tasks，宽屏的一栏）',
    route: '/tasks?list=all',
    /*
     * An `<aside>` is `complementary` to a reader but carries no `role`
     * attribute, so the selector asks for the element the surface actually is.
     */
    surface: 'aside[aria-label="任务详情"]',
    close: 'button[aria-label="关上任务详情"]',
    viewport: { width: 1440, height: 900 },
  },
  {
    name: '待办详情（/tasks，窄屏的整屏面板）',
    route: '/tasks?list=all',
    surface: 'aside[aria-label="任务详情"]',
    close: 'button[aria-label="关上任务详情"]',
    viewport: { width: 390, height: 844 },
  },
];

/** How far the content column is scrolled before the question is asked. */
const SCROLL_BY = 240;

/** Opens the first task's own panel, the way a pointer does (`ADR-0124`). */
const openTaskPanel = async (page) => {
  /*
   * The task's own words, not the "已完成" group header: both are buttons that
   * say whether they are expanded, and only the row carries the task text.
   */
  const row = page.locator('main button[aria-expanded][class*="truncate"]').first();
  await row.click();
  await page.waitForTimeout(800);
};

/**
 * Takes three measurements: whether the strip went with the page, and whether
 * the surface's own control is still what the pointer reaches.
 *
 * @param surface - Selector for the surface that takes over the screen.
 * @param close - Selector for the control inside it.
 * @returns The two answers, and the boxes they were measured from.
 */
function measureInBrowser({ surface, close }) {
  const strip = document.querySelector('[role="status"]');
  const panel = document.querySelector(surface);
  if (strip === null || panel === null) {
    return { strip: strip !== null, panel: panel !== null };
  }

  /** The middle of an element, in viewport coordinates. */
  const centreOf = (element) => {
    const box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };

  /** Whether a point lands in this element or in something inside it. */
  const hits = (element, point) => {
    const found = document.elementFromPoint(point.x, point.y);
    return found !== null && (element === found || element.contains(found));
  };

  const reset = strip.querySelector('button');
  const stripPoint = reset === null ? centreOf(strip) : centreOf(reset);
  const closeButton = panel.querySelector(close);
  const closePoint = closeButton === null ? null : centreOf(closeButton);
  const stripBox = strip.getBoundingClientRect();

  return {
    strip: true,
    panel: true,
    /* Out of the viewport is what "went with the page" means. */
    stripGone: stripBox.bottom <= 0,
    stripBox: [Math.round(stripBox.top), Math.round(stripBox.bottom)].join('-'),
    /*
     * The measurement the rule is about: the panel's own close button must be
     * what the pointer reaches, whatever the strip is doing.
     */
    closeReachable: closePoint === null ? null : hits(closeButton, closePoint),
    /* And where the strip still is, the pointer must not be reaching it instead. */
    stripOnTop: reset === null ? hits(strip, stripPoint) : hits(reset, stripPoint),
  };
}

/*
 * Both shapes of the same panel: a column at a desk width, a sheet on a phone.
 * `ADR-0123` draws the second, and the strip has to behave under both.
 */
let failures = 0;
let checked = 0;

for (const entry of SURFACES) {
  const { browser, page } = await openPage({ viewport: entry.viewport });
  await page.goto(`${process.env.ORG_BASE}${entry.route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await openTaskPanel(page);
  await page.evaluate((by) => {
    const column = document.querySelector('[data-main-scroll]');
    if (column !== null) {
      column.scrollTop = by;
    }
  }, SCROLL_BY);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `/tmp/layer-${checked}.png` });

  const measured = await page.evaluate(measureInBrowser, {
    surface: entry.surface,
    close: entry.close,
  });

  if (measured.strip !== true || measured.panel !== true) {
    console.log(`\n${entry.name} — 量不了：${measured.strip === true ? '' : '没有演示横幅'}${measured.panel === true ? '' : '没有面板'}`);
    continue;
  }

  checked += 1;
  const problems = [];
  if (measured.closeReachable === false) {
    problems.push(`面板自己的关闭按钮点不到（落在${measured.stripOnTop ? '演示横幅' : '别的东西'}上）`);
  }
  if (!measured.stripGone && measured.stripOnTop) {
    problems.push('演示横幅还在最上层');
  }
  failures += problems.length;

  console.log(
    `\n${entry.name} — ${problems.length === 0 ? '✓' : '✗'} ` +
      `横幅 ${measured.stripGone ? '已随页面滚走' : `还在 ${measured.stripBox}`} · ` +
      `关闭按钮${measured.closeReachable === true ? '点得到' : '点不到'}` +
      (problems.length === 0 ? '' : ` · ${problems.join('；')}`),
  );
  await browser.close();
}

console.log(`\n共 ${checked} 处，${failures} 处不对。`);

/*
 * Throwing rather than exiting: the runner stops the server it started in a
 * `finally`, and a probe that exits the process leaves that server behind
 * (`docs/guides/ui-probes.md`).
 */
if (failures > 0) {
  throw new Error(`${failures} 处：演示横幅盖住了它上面的控件`);
}
