#!/usr/bin/env node
/**
 * Checks the document's single, switchable right-hand sidebar (`ADR-0315`).
 *
 * A note opens on its outline. Switching to 引用 keeps the same panel width and
 * the same reading column; below 1180px the panel gives way to the existing
 * outline and material sheets. The reading column never grows beyond its
 * maximum measure, and no width produces a horizontal window scrollbar.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/document-margins-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const noteRoute = `/notes/${encodeURIComponent('技术调研')}`;
const TOLERANCE = 2;

const { browser, page } = await openPage({
  viewport: { width: 1440, height: 900 },
});

/** Opens the note and waits for the editor and sidebar to settle. */
const openNote = async (label) => {
  const response = await page.goto(`${base}${noteRoute}`, {
    waitUntil: 'domcontentloaded',
  });
  assert.equal(response?.status(), 200, `${label}: the note did not open`);
  await waitForWorkspace(page);
  await page.locator('[data-org-editor]').waitFor({ timeout: 15_000 });
  await page.locator('[data-document-sidebar]').waitFor({ state: 'attached', timeout: 15_000 });
  await page.waitForTimeout(300);
};

/** Measures the document layout and its current sidebar mode. */
const measure = () =>
  page.evaluate(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (element === null) {
        return null;
      }
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        x: box.x,
        y: box.y,
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        width: box.width,
        height: box.height,
        display: style.display,
      };
    };
    const textLeft = (selector) => {
      const element = document.querySelector(selector);
      if (element === null) {
        return null;
      }
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().left;
    };
    const visible = (selector, box) =>
      box !== null && box.display !== 'none' && box.width > 1 && box.height > 1;
    const main = rect('main');
    const column = rect('[data-page-reading-column]');
    const pageColumn = rect(
      '[data-page-column]:not([data-page-toolbar-content]):not([data-page-toolbar])',
    );
    const sidebar = rect('[data-document-sidebar]');
    const title = rect('[data-document-title]');
    const editor = rect('[data-org-editor]');
    const outline = rect('[data-document-outline]');
    const material = rect('[data-material-margin]');
    const cards = [...document.querySelectorAll('[data-material-card]')];
    const connectors = [...document.querySelectorAll('[data-material-connector]')];
    const rootStyle = getComputedStyle(document.documentElement);
    const measureValue = rootStyle.getPropertyValue('--app-page-measure').trim();
    const expectedMeasure = measureValue.endsWith('rem')
      ? Number.parseFloat(measureValue) * Number.parseFloat(rootStyle.fontSize)
      : Number.parseFloat(measureValue);

    return {
      main,
      column,
      pageColumn,
      sidebar,
      title,
      editor,
      outlineVisible: visible('[data-document-outline]', outline),
      materialVisible: visible('[data-material-margin]', material),
      sidebarVisible: visible('[data-document-sidebar]', sidebar),
      sidebarMode: document
        .querySelector('[data-document-sidebar]')
        ?.getAttribute('data-document-sidebar-mode'),
      titleLeft: textLeft('[data-document-title]'),
      editorLeft: textLeft('[data-org-editor] .cm-line'),
      expectedMeasure,
      cards: cards.map((card) => ({
        clientHeight: card.clientHeight,
        scrollHeight: card.scrollHeight,
        clientWidth: card.clientWidth,
        scrollWidth: card.scrollWidth,
      })),
      connectorCount: connectors.length,
      horizontalOverflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });

/**
 * Asserts the one reading axis and the stopping width.
 *
 * @param result - Measurements from {@link measure}.
 * @param label - Viewport name for failures.
 * @param hasSidebar - Whether this width draws the desktop sidebar.
 */
const assertReadingAxis = (result, label, hasSidebar) => {
  assert.equal(result.horizontalOverflow, false, `${label}: the window scrolls sideways`);
  assert.ok(result.titleLeft !== null, `${label}: the document has no visible title`);
  assert.ok(result.editorLeft !== null, `${label}: the editor has no rendered line`);
  assert.ok(
    Math.abs(result.titleLeft - result.editorLeft) <= TOLERANCE,
    `${label}: title and writing do not share one reading axis`,
  );
  assert.ok(result.column !== null, `${label}: the reading column is missing`);
  assert.ok(
    result.column.width <= result.expectedMeasure + TOLERANCE,
    `${label}: the reading column grew past ${result.expectedMeasure}px`,
  );
  assert.equal(
    result.sidebarVisible,
    hasSidebar,
    `${label}: the desktop sidebar has the wrong visibility`,
  );
};

/** The document's margin begins on the same line as the writing itself. */
const assertSidebarAlignment = (result, label) => {
  if (!result.sidebarVisible) {
    return;
  }
  assert.ok(result.sidebar !== null, `${label}: the document sidebar is missing`);
  assert.ok(result.editor !== null, `${label}: the editor area is missing`);
  assert.ok(
    Math.abs(result.sidebar.top - result.editor.top) <= TOLERANCE,
    `${label}: the document sidebar starts at ${result.sidebar.top}px, not on the writing rail at ${result.editor.top}px`,
  );
};

try {
  await openNote('1440px');
  const desktop = await measure();
  assertReadingAxis(desktop, '1440px', true);
  assertSidebarAlignment(desktop, '1440px');
  assert.equal(desktop.sidebarMode, 'outline', '1440px: a note does not open on its outline');
  assert.equal(desktop.outlineVisible, true, '1440px: the default outline is not drawn');
  assert.equal(desktop.materialVisible, false, '1440px: references compete with the outline');
  assert.ok(
    desktop.sidebar !== null && Math.abs(desktop.sidebar.width - 288) <= TOLERANCE,
    `1440px: the document sidebar is ${String(desktop.sidebar?.width)}px, not 288px`,
  );
  assert.ok(
    desktop.main !== null &&
      desktop.pageColumn !== null &&
      Math.abs(desktop.pageColumn.left - desktop.main.left) <= 36 + TOLERANCE,
    '1440px: the document column starts outside the card',
  );

  await page.getByRole('tab', { name: /^引用/u }).click();
  const references = await measure();
  assertReadingAxis(references, '1440px references', true);
  assertSidebarAlignment(references, '1440px references');
  assert.equal(references.sidebarMode, 'references', '1440px: 引用 is not active');
  assert.equal(references.outlineVisible, false, '1440px: the outline remains beside 引用');
  assert.equal(references.materialVisible, true, '1440px: 引用 draws no material');
  assert.ok(references.cards.length > 0, '1440px: the reference sidebar has no material cards');
  assert.ok(references.connectorCount > 0, '1440px: the material groups have no connector');
  assert.equal(
    references.cards.filter(
      (card) =>
        card.scrollHeight > card.clientHeight + 1 ||
        card.scrollWidth > card.clientWidth + 1,
    ).length,
    0,
    '1440px: a material card clips its content',
  );
  assert.ok(
    desktop.column !== null &&
      references.column !== null &&
      desktop.sidebar !== null &&
      references.sidebar !== null,
  );
  for (const field of ['left', 'width']) {
    assert.ok(
      Math.abs(desktop.column[field] - references.column[field]) <= TOLERANCE,
      `1440px: switching to 引用 moved the reading ${field}`,
    );
    assert.ok(
      Math.abs(desktop.sidebar[field] - references.sidebar[field]) <= TOLERANCE,
      `1440px: switching to 引用 changed the sidebar ${field}`,
    );
  }
  console.log('✓ 1440px: one 288px sidebar switches 大纲 / 引用 without moving the writing');

  await page.getByRole('tab', { name: '大纲' }).click();
  assert.equal((await measure()).sidebarMode, 'outline');

  await page.setViewportSize({ width: 1180, height: 820 });
  await openNote('1180px');
  const mac = await measure();
  assertReadingAxis(mac, '1180px', true);
  assert.equal(mac.sidebarMode, 'outline', '1180px: the sidebar does not reset to the outline');
  assert.equal(
    await page.getByRole('button', { name: '大纲', exact: true }).isVisible().catch(() => false),
    false,
    '1180px: the desktop sidebar and the outline sheet are both visible',
  );
  assert.equal(
    await page.getByRole('button', { name: '材料', exact: true }).isVisible().catch(() => false),
    false,
    '1180px: the desktop sidebar and the material sheet are both visible',
  );
  console.log('✓ 1180px: the sidebar is desktop-only and resets each note to the outline');

  await page.setViewportSize({ width: 1024, height: 768 });
  await openNote('1024px');
  const compact = await measure();
  assertReadingAxis(compact, '1024px', false);
  assert.equal(compact.sidebarMode, 'outline', '1024px: the hidden sidebar lost its default mode');
  assert.equal(
    await page.getByRole('button', { name: '大纲', exact: true }).isVisible().catch(() => false),
    true,
    '1024px: the outline sheet has no entrance',
  );
  assert.equal(
    await page.getByRole('button', { name: '材料', exact: true }).isVisible().catch(() => false),
    true,
    '1024px: the material sheet has no entrance',
  );

  await page.getByRole('button', { name: '大纲', exact: true }).click();
  const outlineSheet = page.getByRole('dialog', { name: '大纲' });
  await outlineSheet.waitFor();
  assert.equal(
    await outlineSheet.getByRole('heading', { name: '大纲' }).isVisible(),
    true,
    '1024px: the outline sheet has no visible title',
  );
  assert.equal(
    await outlineSheet.getByRole('button', { name: '关闭' }).isVisible(),
    true,
    '1024px: the outline sheet has no close control',
  );
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: '材料', exact: true }).click();
  const materialSheet = page.getByRole('dialog', { name: '材料' });
  await materialSheet.waitFor();
  assert.equal(
    await materialSheet.getByRole('heading', { name: '材料' }).isVisible(),
    true,
    '1024px: the material sheet has no visible title',
  );
  assert.ok(
    (await materialSheet.locator('[data-material-card]').count()) > 0,
    '1024px: the material sheet has no cards',
  );
  await page.keyboard.press('Escape');
  console.log('✓ 1024px: the sidebar becomes titled outline and material sheets');

  await page.setViewportSize({ width: 390, height: 844 });
  await openNote('390px');
  const phone = await measure();
  assertReadingAxis(phone, '390px', false);
  assert.equal(
    await page.getByRole('button', { name: '大纲', exact: true }).isVisible().catch(() => false),
    true,
    '390px: the phone has no outline entrance',
  );
  assert.equal(
    await page.getByRole('button', { name: '材料', exact: true }).isVisible().catch(() => false),
    true,
    '390px: the phone has no material entrance',
  );
  console.log('✓ 390px: the sheets are the compact fallback and the prose keeps its measure');

  await page.setViewportSize({ width: 1800, height: 1000 });
  await openNote('1800px');
  const wide = await measure();
  assertReadingAxis(wide, '1800px', true);
  assert.ok(wide.main !== null && wide.pageColumn !== null);
  const left = wide.pageColumn.left - wide.main.left;
  const right = wide.main.right - wide.pageColumn.right;
  assert.ok(
    Math.abs(left - right) <= TOLERANCE,
    `1800px: the capped document column is not centred (${left.toFixed(1)} / ${right.toFixed(
      1,
    )}px)`,
  );
  console.log('✓ 1800px: the document column stops growing and the remaining width is centred');
} finally {
  await browser.close();
}
