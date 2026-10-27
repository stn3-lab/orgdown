#!/usr/bin/env node
/**
 * Measures the workbench's two readings of one document.
 *
 * The unit tests can prove which material is selected; only Chromium can prove
 * that the annotation rail is the prototype's 275px track, that the writing
 * stays 680px wide, that the view lives in the address, and that the canvas
 * still pans, zooms and draws its minimap. Screenshots in both appearances are
 * left beside the Da Vinci prototype captures.
 *
 * Run with a realistic workspace:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/cluster-workbench-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const screens = '.tmp/redesign/da-vinci/screens';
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

/** Reads the measured annotation geometry. */
const annotationGeometry = () =>
  page.evaluate(() => {
    const workspace = document.querySelector('[data-workbench-layout="annotations"]');
    const rail = document.querySelector('[data-annotation-rail]');
    const article = document.querySelector('[data-annotation-document] article');
    const selected = document.querySelector(
      '[data-annotation-key][data-selected="true"] button',
    );
    return {
      view: workspace?.getAttribute('data-workbench-view') ?? null,
      railWidth: rail?.getBoundingClientRect().width ?? null,
      articleWidth: article?.getBoundingClientRect().width ?? null,
      selected: selected?.getAttribute('aria-label') ?? null,
      highlightedLines: document.querySelectorAll('[data-org-line][data-highlighted="true"]')
        .length,
      documentScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      viewport: [innerWidth, innerHeight],
    };
  });

try {
  const route = `${base}/notes/${encodeURIComponent('技术调研')}?view=annotations`;
  await page.goto(route, { waitUntil: 'networkidle' });
  await page.getByRole('region', { name: '引用工作区' }).waitFor();
  await ensureDark();

  const annotations = await annotationGeometry();
  assert.equal(annotations.view, 'annotations', 'the annotated reading did not open');
  assert.ok(
    annotations.railWidth !== null && Math.abs(annotations.railWidth - 275) < 1,
    `the annotation rail is not 275px wide (measured ${String(annotations.railWidth)}px)`,
  );
  assert.ok(
    annotations.articleWidth !== null && annotations.articleWidth <= 680.5,
    `the writing is wider than 680px (measured ${String(annotations.articleWidth)}px)`,
  );
  assert.equal(annotations.highlightedLines, 0, 'the page selected a material before the reader did');
  assert.deepEqual(annotations.documentScroll, annotations.viewport, 'the host window scrolls');

  const material = page.getByRole('button', { name: '定位到资料「间隔重复」' });
  await material.click();
  await page.waitForFunction(
    () => document.querySelectorAll('[data-org-line][data-highlighted="true"]').length === 1,
  );
  const afterCard = await annotationGeometry();
  assert.equal(afterCard.selected, '定位到资料「间隔重复」');
  assert.equal(afterCard.highlightedLines, 1, 'the selected annotation did not locate its line');

  const lineButtons = page.locator('[data-org-line][role="button"]');
  assert.ok((await lineButtons.count()) >= 2, 'the document has no activatable reference lines');
  const firstLine = await lineButtons.nth(0).getAttribute('data-org-line');
  const secondLine = await lineButtons.nth(1).getAttribute('data-org-line');
  assert.notEqual(firstLine, secondLine, 'the probe picked the same line twice');
  await lineButtons.nth(1).click();
  await page.waitForFunction(() => {
    const selected = document.querySelector('[data-annotation-key][data-selected="true"] button');
    return selected !== null && selected.getAttribute('aria-label') !== '定位到资料「间隔重复」';
  });
  const carriedLabel = await page
    .locator('[data-annotation-key][data-selected="true"] button')
    .getAttribute('aria-label')
    .then((label) => label?.replace(/^定位到资料「|」$/gu, '') ?? '');
  console.log(
    `✓ annotations: rail ${Math.round(annotations.railWidth)}px · writing ${Math.round(annotations.articleWidth)}px · card ↔ line`,
  );

  await page.screenshot({ path: `${screens}/cluster-annotations-dark.png` });

  await page.getByRole('link', { name: '画布', exact: true }).click();
  await page.waitForURL(/view=canvas/u);
  await page.getByRole('application', { name: '画布' }).waitFor();
  assert.equal(
    await page.locator('[data-workbench-view="canvas"]').count(),
    1,
    'the canvas reading did not replace the annotation reading',
  );
  const inspector = page.locator('[data-material-inspector]');
  await inspector.waitFor();
  assert.match(
    (await inspector.innerText()).replace(/\s+/gu, ' '),
    new RegExp(carriedLabel, 'u'),
    'the material selected in the document was not carried into the canvas inspector',
  );

  const card = page.locator('[data-cluster-canvas] div.cursor-grab', { hasText: '间隔重复' }).first();
  await card.waitFor();
  const cardBox = await card.boundingBox();
  assert.ok(cardBox !== null, 'the material card has no measurable box');
  await page.mouse.move(cardBox.x + 8, cardBox.y + 8);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('[data-material-inspector]')?.textContent?.includes('间隔重复'));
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
  await page.getByRole('button', { name: '在引用里定位' }).click();
  await page.waitForURL(/view=annotations/u);
  await page.getByRole('region', { name: '引用工作区' }).waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector('[data-annotation-key][data-selected="true"] button') !== null &&
      document.querySelectorAll('[data-org-line][data-highlighted="true"]').length === 1,
  );
  console.log('✓ inspector: 在引用里定位 carries the same material back to its line');
  await page.screenshot({ path: `${screens}/cluster-annotations-light.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('region', { name: '引用工作区' }).waitFor();
  const mobile = await annotationGeometry();
  assert.equal(
    mobile.documentScroll[0],
    mobile.viewport[0],
    'the annotation view scrolls sideways at a phone width',
  );
  assert.ok(
    mobile.articleWidth !== null && mobile.articleWidth <= 390,
    `the writing overflows a phone (measured ${String(mobile.articleWidth)}px)`,
  );
  await page.screenshot({ path: `${screens}/cluster-annotations-mobile.png` });
  console.log('✓ mobile: the rail follows the document and neither scrolls sideways');
  console.log(`screenshots: ${screens}/cluster-*.png`);
} finally {
  await browser.close();
}
