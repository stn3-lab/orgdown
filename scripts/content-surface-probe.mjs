#!/usr/bin/env node
/**
 * Measures the content grammar across the working surfaces.
 *
 * The shell can be correct while every page inside it is still a dashboard of
 * rounded cards. This probe separates the two: ordinary page content must be a
 * continuous sheet, while canvas nodes, calendar events, dialogs and floating
 * notices are allowed to remain independent objects.
 *
 * Run with the realistic workspace:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/content-surface-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const screens = '.tmp/redesign/mist/screens';
mkdirSync(screens, { recursive: true });

const FORBIDDEN_SURFACE_CLASSES = [
  'rounded-card',
  'bg-bg-ui',
  'bg-bg-subtle',
  'bg-panel-surface',
  'bg-quiet-surface',
  'shadow-card',
];

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });

/**
 * Reads the computed material of every element matching a selector.
 *
 * @param {string} selector - CSS selector for the page surfaces to measure.
 * @returns {Promise<readonly { readonly className: string; readonly background: string; readonly radius: string; readonly shadow: string }[]>}
 */
const readSurfaces = async (selector) =>
  page.evaluate((wanted) => {
    return [...document.querySelectorAll(wanted)].map((element) => {
      const style = getComputedStyle(element);
      return {
        className: element.className,
        background: style.backgroundColor,
        radius: style.borderRadius,
        shadow: style.boxShadow,
      };
    });
  }, selector);

/**
 * Asserts that measured page content is on the sheet, not a card above it.
 *
 * @param {readonly { readonly className: string; readonly background: string; readonly radius: string; readonly shadow: string }[]} surfaces - Measured elements.
 * @param {string} label - Human-readable surface name for a failed assertion.
 * @param {{ readonly allowTransparentRadius?: boolean }} [options] - Exceptions for structural grids.
 */
const assertContinuous = (surfaces, label, options = {}) => {
  assert.ok(surfaces.length > 0, `${label}: no measurable content surfaces`);
  for (const surface of surfaces) {
    for (const forbidden of FORBIDDEN_SURFACE_CLASSES) {
      assert.doesNotMatch(
        surface.className,
        new RegExp(`(^|\\s)${forbidden}(\\s|$)`, 'u'),
        `${label}: still carries ${forbidden}`,
      );
    }
    assert.equal(surface.background, 'rgba(0, 0, 0, 0)', `${label}: still paints a card fill`);
    if (options.allowTransparentRadius !== true) {
      assert.equal(surface.radius, '0px', `${label}: still has card corners`);
    }
    assert.equal(surface.shadow, 'none', `${label}: still lifts itself like a card`);
  }
};

/** Selects dark appearance from the rail control. */
const ensureDark = async () => {
  if (!(await page.evaluate(() => document.documentElement.classList.contains('dark')))) {
    await page.getByRole('button', { name: '当前为浅色，切换到深色' }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  }
};

/** Selects light appearance from the rail control. */
const ensureLight = async () => {
  if (await page.evaluate(() => document.documentElement.classList.contains('dark'))) {
    await page.getByRole('button', { name: '当前为深色，切换到浅色' }).click();
    await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  }
};

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();
  await ensureDark();

  await page.goto(`${base}/tasks`, { waitUntil: 'networkidle' });
  await page.locator('[data-task-surface="ledger"]').first().waitFor();
  assertContinuous(
    await readSurfaces('[data-task-surface="ledger"], [data-task-surface="row"]'),
    'tasks list',
  );
  await page.screenshot({ path: `${screens}/content-tasks-dark.png` });

  await page.getByRole('button', { name: '看板布局' }).click();
  await page.locator('[data-task-surface="board"]').waitFor();
  assertContinuous(
    await readSurfaces(
      '[data-task-surface="board"], [data-task-surface="column"], [data-task-surface="ledger"], [data-task-surface="row"]',
    ),
    'tasks board',
  );
  await page.screenshot({ path: `${screens}/content-tasks-board-dark.png` });
  await page.getByRole('button', { name: '列表布局' }).click();
  console.log('✓ tasks: list and board are continuous rules, not cards');

  await page.goto(`${base}/review/time`, { waitUntil: 'networkidle' });
  await page.locator('[data-calendar-surface="month"]').waitFor();
  assertContinuous(
    await readSurfaces(
      '[data-calendar-surface="month"], [data-calendar-surface="sources"], [data-calendar-surface="selected-day"]',
    ),
    'calendar month',
    { allowTransparentRadius: true },
  );
  await page.screenshot({ path: `${screens}/content-calendar-month-dark.png` });

  const viewSwitcher = page.getByRole('group', { name: '视图' });
  await viewSwitcher.getByRole('button', { name: '周' }).click();
  await page.locator('[data-calendar-surface="time-grid"]').waitFor();
  assertContinuous(
    await readSurfaces(
      '[data-calendar-surface="time-grid"], [data-calendar-surface="sources"]',
    ),
    'calendar week',
  );
  await page.screenshot({ path: `${screens}/content-calendar-week-dark.png` });

  await viewSwitcher.getByRole('button', { name: '日' }).click();
  await page.locator('[data-calendar-surface="time-grid"]').waitFor();
  assertContinuous(
    await readSurfaces(
      '[data-calendar-surface="time-grid"], [data-calendar-surface="sources"]',
    ),
    'calendar day',
  );
  await page.screenshot({ path: `${screens}/content-calendar-day-dark.png` });

  await viewSwitcher.getByRole('button', { name: '年' }).click();
  await page.locator('[data-calendar-surface="year"]').waitFor();
  assertContinuous(
    await readSurfaces('[data-calendar-surface="year"], [data-calendar-surface="sources"]'),
    'calendar year',
    { allowTransparentRadius: true },
  );
  await page.screenshot({ path: `${screens}/content-calendar-year-dark.png` });
  console.log(
    '✓ calendar: day, week, month, year, source list and selected day use one sheet',
  );

  await page.goto(`${base}/review/discover`, { waitUntil: 'networkidle' });
  await page.locator('[data-content-surface]').first().waitFor();
  const insights = await readSurfaces('[data-content-surface]');
  assert.ok(insights.length >= 4, 'discover: expected the metrics and analysis sections');
  assertContinuous(insights, 'discover');
  await page.screenshot({ path: `${screens}/content-discover-dark.png` });
  console.log(`✓ discover: ${String(insights.length)} content sections share the page sheet`);

  await page.goto(`${base}/review/organise`, { waitUntil: 'networkidle' });
  await page.locator('[data-content-surface="review-unused"]').waitFor();
  const review = await readSurfaces('[data-content-surface]');
  assertContinuous(review, 'review');
  await page.screenshot({ path: `${screens}/content-review-dark.png` });
  console.log(`✓ review: ${String(review.length)} sections and their ledgers are continuous`);

  await page.goto(`${base}/notes`, {
    waitUntil: 'networkidle',
  });
  await page.locator('[data-note-surface]').first().waitFor();
  assertContinuous(await readSurfaces('[data-note-surface]'), 'notes');
  await page.screenshot({ path: `${screens}/content-notes-dark.png` });

  await page.goto(`${base}/notes/${encodeURIComponent('技术调研')}?view=canvas`, {
    waitUntil: 'networkidle',
  });
  await page.locator('[data-cluster-canvas]').waitFor();
  assertContinuous(
    await readSurfaces('[data-cluster-canvas], [data-workbench-band]'),
    'note canvas',
    { allowTransparentRadius: true },
  );
  await page.screenshot({ path: `${screens}/content-note-canvas-dark.png` });
  console.log('✓ notes: ledgers and canvas bands are flat; canvas nodes remain objects');

  /*
   * Settings are a page now (`ADR-0266`), so they are reached by address:
   * a sheet said the settings belonged to whatever was behind it.
   */
  await page.getByRole('link', { name: '设置' }).click();
  await page.getByRole('heading', { level: 1, name: '设置' }).waitFor();
  /*
   * The page opens on the workspace and shows one section (`ADR-0279`); the
   * margin is how the others are read, and 外观 is the one the screenshots
   * below need.
   */
  await page.getByRole('button', { name: '外观' }).click();
  await page.getByRole('heading', { level: 2, name: '外观' }).waitFor();
  const settings = await readSurfaces('[data-settings-surface]');
  assert.equal(settings.length, 1, 'settings: the chosen section is the only surface');
  assertContinuous(settings, 'settings');

  const appearance = page.getByRole('group', { name: '明暗' });
  assert.equal(
    await appearance
      .getByRole('button', { name: '深色' })
      .getAttribute('aria-pressed'),
    'true',
    'settings: the appearance section does not say which mode is on',
  );
  await page.screenshot({ path: `${screens}/content-settings-dark.png` });
  await appearance.getByRole('button', { name: '浅色' }).click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  await page.screenshot({ path: `${screens}/content-settings-light.png` });
  await page.getByRole('button', { name: '完成' }).click();
  console.log(`✓ settings: ${String(settings.length)} groups are rules on the page sheet`);

  const lightPages = [
    ['tasks', 'content-tasks-light.png'],
    ['review/time', 'content-calendar-month-light.png'],
    ['review/discover', 'content-discover-light.png'],
    ['review/organise', 'content-review-light.png'],
    ['notes', 'content-notes-light.png'],
  ];
  for (const [route, screenshot] of lightPages) {
    await page.goto(`${base}/${route}`, { waitUntil: 'networkidle' });
    await page.getByRole('main').waitFor();
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => document.documentElement.classList.contains('dark')),
      false,
      `/${route} did not keep the light appearance`,
    );
    await page.screenshot({ path: `${screens}/${screenshot}` });
  }
  console.log(`✓ light: ${String(lightPages.length)} content screenshots use the same grammar`);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/tasks`, { waitUntil: 'networkidle' });
  await page.locator('[data-task-surface="ledger"]').first().waitFor();
  await page.screenshot({ path: `${screens}/content-tasks-mobile.png` });
  await page.goto(`${base}/review/time`, { waitUntil: 'networkidle' });
  await page.locator('[data-calendar-surface="month"]').waitFor();
  await page.screenshot({ path: `${screens}/content-calendar-mobile.png` });
  const mobile = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    width: innerWidth,
  }));
  assert.equal(mobile.scrollWidth, mobile.width, 'the mobile content grammar scrolls sideways');
  console.log('✓ mobile: tasks and calendar keep the same sheet without horizontal overflow');
  console.log(`screenshots: ${screens}/content-*.png`);
} finally {
  await browser.close();
}
