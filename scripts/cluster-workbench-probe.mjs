#!/usr/bin/env node
/**
 * Measures a note's canvas and the way back to its body (`ADR-0261`,
 * `ADR-0290`).
 *
 * The unit tests can prove what a card means; only Chromium can prove that the
 * canvas pans, zooms and draws its minimap, that the material selected there
 * opens the body at the section that names it, and that the page does not scroll
 * sideways at a phone width. Screenshots in both appearances are left under
 * `.tmp/redesign/mist/screens/`.
 *
 * The references themselves no longer have a reading of their own: they stand
 * beside the line that quotes them in 正文 (`ADR-0290`), and
 * `reference-rail-probe.mjs` measures that column.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/cluster-workbench-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const NOTE = encodeURIComponent('技术调研');
const screens = '.tmp/redesign/mist/screens';
mkdirSync(screens, { recursive: true });

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });

/** Selects the dark appearance without assuming what the last probe left behind. */
const ensureDark = async () => {
  if (!(await page.evaluate(() => document.documentElement.classList.contains('dark')))) {
    await page.getByRole('button', { name: '当前为浅色，切换到深色' }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  }
};

/** Selects the light appearance without assuming what the last probe left behind. */
const ensureLight = async () => {
  if (await page.evaluate(() => document.documentElement.classList.contains('dark'))) {
    await page.getByRole('button', { name: '当前为深色，切换到浅色' }).click();
    await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  }
};

/** Whether the document scrolls sideways, which no screen should. */
const horizontalOverflow = () =>
  page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );

try {
  await page.goto(`${base}/notes/${NOTE}?view=canvas`, { waitUntil: 'networkidle' });
  await waitForWorkspace(page);
  await ensureDark();

  const canvasReading = page.getByRole('application', { name: '画布' });
  await canvasReading.waitFor();
  assert.equal(
    await page.locator('[data-workbench-view="canvas"]').count(),
    1,
    'the canvas reading did not open',
  );
  assert.equal(await horizontalOverflow(), 0, '画布：横向溢出了');
  assert.equal(
    await page.locator('[data-reference-window]').count(),
    0,
    '画布：引用栏不该出现在画布读法里',
  );
  const inspector = page.locator('[data-material-inspector]');
  await inspector.waitFor();

  /*
   * The canvas is one arrangement of the same material the body quotes
   * (`ADR-0261`), so the card the reader taps is the card the inspector names.
   */
  const card = page.locator('[data-cluster-canvas] div.cursor-grab', { hasText: '间隔重复' }).first();
  await card.waitFor();
  const cardBox = await card.boundingBox();
  assert.ok(cardBox !== null, 'the material card has no measurable box');
  await page.mouse.move(cardBox.x + 8, cardBox.y + 8);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForFunction(() =>
    document.querySelector('[data-material-inspector]')?.textContent?.includes('间隔重复'),
  );
  assert.equal(await card.getAttribute('data-selected'), 'true', 'tapping a card did not select it');
  await page.screenshot({ path: `${screens}/cluster-canvas-dark.png` });

  const canvas = page.getByRole('application', { name: '画布' });
  const transform = () => canvas.locator(':scope > div').first().getAttribute('style');
  const beforeZoom = await transform();
  await page.getByRole('button', { name: '放大' }).click();
  await page.waitForFunction(
    (before) =>
      document.querySelector('[data-cluster-canvas] > div')?.getAttribute('style') !== before,
    beforeZoom,
  );
  let afterZoom = await transform();
  assert.notEqual(afterZoom, beforeZoom, 'the zoom control did not move the canvas');

  const minimap = page.getByRole('button', { name: '小地图：点一下就把视野移过去' });
  for (let step = 0; step < 5 && (await minimap.count()) === 0; step += 1) {
    const before = afterZoom;
    await page.getByRole('button', { name: '放大' }).click();
    await page.waitForFunction(
      (previous) =>
        document.querySelector('[data-cluster-canvas] > div')?.getAttribute('style') !== previous,
      before,
    );
    afterZoom = await transform();
  }
  await minimap.waitFor();
  const mapBox = await minimap.boundingBox();
  assert.ok(mapBox !== null, 'the minimap has no measurable box');
  await page.mouse.click(mapBox.x + mapBox.width * 0.75, mapBox.y + mapBox.height * 0.7);
  await page.waitForFunction(
    (before) =>
      document.querySelector('[data-cluster-canvas] > div')?.getAttribute('style') !== before,
    afterZoom,
  );

  const canvasBox = await canvas.boundingBox();
  assert.ok(canvasBox !== null, 'the canvas has no measurable box');
  const beforePan = await transform();
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.85, canvasBox.y + canvasBox.height * 0.85);
  await page.mouse.down();
  await page.mouse.move(
    canvasBox.x + canvasBox.width * 0.75,
    canvasBox.y + canvasBox.height * 0.75,
    { steps: 4 },
  );
  await page.mouse.up();
  await page.waitForFunction(
    (before) =>
      document.querySelector('[data-cluster-canvas] > div')?.getAttribute('style') !== before,
    beforePan,
  );
  console.log('✓ canvas: selection, zoom, minimap jump and background pan all move the view');

  await ensureLight();
  await page.screenshot({ path: `${screens}/cluster-canvas-light.png` });

  /*
   * The way back is the body, not another reading (`ADR-0290`): locating a
   * material opens 正文 at the section that names it and marks the line, so the
   * citation and the sentence it supports are one click apart.
   */
  await page.getByRole('button', { name: '在正文里定位' }).click();
  await page.waitForURL(
    (url) => url.pathname.startsWith('/notes/') && url.searchParams.has('section'),
  );
  await page.waitForFunction(
    () =>
      document.querySelector('[data-org-editor]') !== null &&
      document.querySelectorAll('[data-org-editor] .cm-line[data-highlighted="true"]').length === 1,
  );
  await page.locator('[data-reference-window]').first().waitFor();
  assert.equal(
    await page.locator('[data-reference-window]').count(),
    1,
    '正文：回到正文后没有引用栏',
  );
  console.log('✓ inspector: 在正文里定位 opens the body at the section and marks its line');
  await page.screenshot({ path: `${screens}/cluster-body-light.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/notes/${NOTE}?view=canvas`, { waitUntil: 'networkidle' });
  await waitForWorkspace(page);
  await page.getByRole('application', { name: '画布' }).waitFor();
  assert.equal(await horizontalOverflow(), 0, '画布（手机宽度）：横向溢出了');
  const phoneWidth = await page.evaluate(
    () => document.querySelector('[data-workbench-view="canvas"]')?.getBoundingClientRect().width ?? 0,
  );
  assert.ok(phoneWidth > 0 && phoneWidth <= 390, `画布在手机上宽 ${String(phoneWidth)}px`);
  await page.screenshot({ path: `${screens}/cluster-canvas-mobile.png` });
  console.log('✓ mobile: the canvas fits a phone without scrolling sideways');
  console.log(`screenshots: ${screens}/cluster-*.png`);
} finally {
  await browser.close();
}
