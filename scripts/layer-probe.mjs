#!/usr/bin/env node
/**
 * The line that says "this is demo data", and the surfaces that stick here.
 *
 * `docs/design-system.md` §5 has the rule: **the dataset reports from the rail,
 * not from the page** (`ADR-0267`). It used to be a strip at the head of the
 * content column, where it either scrolled away or stuck over the page's own
 * controls; it now sits beside 设置, where the session's other facts live, and
 * the content column is left to the work.
 *
 * This probe asks the only question that settles the move: with the task panel
 * open and the content column scrolled, is the panel's close button what the
 * pointer reaches, and is the dataset line outside the scrolling column? On a
 * phone the rail is a drawer, so the line is simply closed with it — the probe
 * records that rather than calling it a failure.
 *
 * Run it through the host, which starts the application and sets `ORG_BASE`:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/layer-probe.mjs --seed demo
 * ```
 *
 * It needs a dataset (`--seed demo`): the line only exists when the workspace is
 * a copy, and a line that is not there is not a rule that is being kept. The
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
 * Takes the measurements the rule is about: where the dataset line lives, and
 * whether the surface's own control is what the pointer reaches.
 *
 * @param surface - Selector for the surface that takes over the screen.
 * @param close - Selector for the control inside it.
 * @returns The answers, and the boxes they were measured from.
 */
function measureInBrowser({ surface, close }) {
  const strip = document.querySelector('[data-seed-banner]');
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

  const closeButton = panel.querySelector(close);
  const closePoint = closeButton === null ? null : centreOf(closeButton);
  const stripBox = strip.getBoundingClientRect();
  const rail = strip.closest('aside');

  return {
    strip: true,
    panel: true,
    /* The rail's drawer is closed on a phone, so the line has no box there. */
    stripVisible: stripBox.width > 0 && stripBox.height > 0,
    stripInRail: rail !== null,
    /* A line inside the scrolling column is the failure this move removes. */
    stripInMain: strip.closest('main') !== null,
    stripBox: [Math.round(stripBox.top), Math.round(stripBox.bottom)].join('-'),
    /*
     * The measurement the rule is about: the panel's own close button must be
     * what the pointer reaches, whatever else is on screen.
     */
    closeReachable: closePoint === null ? null : hits(closeButton, closePoint),
    stripOnTop: stripBox.width === 0 ? false : hits(strip, centreOf(strip)),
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
  if (measured.stripInMain) {
    problems.push('演示数据行还在内容列里');
  }
  if (measured.stripInRail !== true) {
    problems.push('演示数据行不在侧栏');
  }
  failures += problems.length;

  console.log(
    `\n${entry.name} — ${problems.length === 0 ? '✓' : '✗'} ` +
      `数据行 ${measured.stripVisible ? `在侧栏 ${measured.stripBox}` : '随抽屉收起'} · ` +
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
  throw new Error(`${failures} 处：演示数据行或面板的位置不对`);
}
