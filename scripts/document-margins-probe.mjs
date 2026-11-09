#!/usr/bin/env node
/**
 * Checks the document outline, inline information and reference rail after
 * `ADR-0325`, `ADR-0326`, `ADR-0330` and `ADR-0337`.
 *
 * The outline belongs to the application rail while a document is open.
 * References occupy the right-hand evidence rail with no information cards or
 * document-sidebar tabs. Document information stays in the writing surface:
 * drawers start folded as their original opener chip, delimited blocks start
 * expanded with that opener and a close control, and the file preamble uses a
 * segment disclosure with no synthetic begin/end markers. Hovering either half
 * of a reference pair lights its partner; no line is drawn across the columns.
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

const noteRoute = `/notes/${encodeURIComponent('间隔重复')}`;
const referenceRoute = `/notes/${encodeURIComponent('技术调研')}`;
const TOLERANCE = 2;

const { browser, page } = await openPage({
  viewport: { width: 1440, height: 900 },
});

/**
 * Opens the note and waits for the editor and evidence rail to settle.
 *
 * @param route - Note address to open.
 * @param label - Viewport name for useful failures.
 */
const openNote = async (route, label) => {
  const response = await page.goto(`${base}${route}`, {
    waitUntil: 'domcontentloaded',
  });
  assert.equal(response?.status(), 200, `${label}: the note did not open`);
  await waitForWorkspace(page);
  await page.locator('[data-org-editor]').waitFor({ timeout: 15_000 });
  await page.waitForFunction(
    () =>
      document.querySelector('[data-document-sidebar]') !== null ||
      [...document.querySelectorAll('button')].some(
        (button) => button.textContent?.trim() === '材料',
      ),
    undefined,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(350);
};

/**
 * Measures the reading axis, the evidence stream and its responsive fallback.
 *
 * @returns The current document geometry.
 */
const measure = () =>
  page.evaluate(() => {
    const element = (selector) => document.querySelector(selector);
    const box = (selector) => {
      const node = element(selector);
      if (node === null) {
        return null;
      }
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
        display: style.display,
        visibility: style.visibility,
      };
    };
    const visible = (selector, measured = box(selector)) =>
      measured !== null &&
      measured.display !== 'none' &&
      measured.visibility !== 'hidden' &&
      measured.width > 1 &&
      measured.height > 1;
    const textLeftOf = (node) => {
      if (node === null) {
        return null;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().left;
    };
    const textLeft = (selector) => textLeftOf(element(selector));
    const outlineLabel = [...document.querySelectorAll('[data-sidebar-context] p')].find(
      (node) => node.textContent?.trim() === '大纲',
    );
    const rootStyle = getComputedStyle(document.documentElement);
    const measureValue = rootStyle.getPropertyValue('--app-page-measure').trim();
    const expectedMeasure = measureValue.endsWith('rem')
      ? Number.parseFloat(measureValue) * Number.parseFloat(rootStyle.fontSize)
      : Number.parseFloat(measureValue);
    const evidence = element('[data-document-sidebar]');
    const material = element('[data-material-group]');
    const writingLine = [...document.querySelectorAll('[data-org-editor] .cm-line')].find(
      (line) => {
        const rect = line.getBoundingClientRect();
        return (
          rect.width > 1 &&
          rect.height > 1 &&
          line.querySelector('[data-inline-information-host]') === null &&
          (line.textContent ?? '').trim() !== ''
        );
      },
    );
    const preambleHeader = element(
      '[data-inline-information-shape="preamble"] [data-source-range-header]',
    );
    const preambleSummary = element(
      '[data-inline-information-shape="preamble"] [data-source-range-summary]',
    );
    const drawerLine = element('[data-inline-document-source="drawer"]')?.closest(
      '.cm-line',
    );
    const headingWithDrawer =
      drawerLine?.previousElementSibling?.classList.contains('cm-org-heading') === true
        ? drawerLine.previousElementSibling
        : null;

    return {
      main: box('main'),
      pageColumn: box(
        '[data-page-column]:not([data-page-toolbar-content]):not([data-page-toolbar])',
      ),
      readingColumn: box('[data-page-reading-column]'),
      documentMargin: box('[data-document-margin]'),
      evidence: box('[data-document-sidebar]'),
      titleLeft: textLeft('[data-document-title]'),
      editorLeft: textLeftOf(writingLine ?? null),
      railNavTextLeft: textLeft(
        '[data-sidebar-rail] nav[aria-label="三个目的地"] a span',
      ),
      outlineLabelLeft: textLeftOf(outlineLabel ?? null),
      activeOutlineTextLeft: textLeft(
        '[data-note-outline-rail] [aria-current="location"]',
      ),
      expectedMeasure,
      sidebarMode: evidence?.getAttribute('data-document-sidebar-mode') ?? null,
      sidebarVisible: visible('[data-document-sidebar]'),
      evidenceStreamCount: document.querySelectorAll('[data-evidence-stream]').length,
      outlineVisible: visible('[data-note-outline-rail]'),
      documentTabCount: document.querySelectorAll('[role="tab"]').length,
      informationRailCount:
        document.querySelectorAll('[data-information-rail-item]').length,
      materialGroupCount: document.querySelectorAll('[data-material-group]').length,
      materialCardCount: document.querySelectorAll('[data-material-card]').length,
      materialInEvidence:
        material !== null && evidence !== null && evidence.contains(material),
      materialConnectorCount:
        document.querySelectorAll('[data-material-connector]').length,
      materialAnchorCount: document.querySelectorAll('[data-material-anchor]').length,
      preambleSegmentCount:
        document.querySelectorAll('[data-inline-information-shape="preamble"]').length,
      inlineSourceCount:
        document.querySelectorAll('[data-inline-document-source]').length,
      inlineKeywordCount:
        document.querySelectorAll('[data-inline-document-source="keyword"]').length,
      inlineDrawerCount:
        document.querySelectorAll('[data-inline-document-source="drawer"]').length,
      preambleHeaderLeft: preambleHeader?.getBoundingClientRect().left ?? null,
      preambleHeaderRight: preambleHeader?.getBoundingClientRect().right ?? null,
      preambleSummaryLeft: preambleSummary?.getBoundingClientRect().left ?? null,
      preambleSummaryRight: preambleSummary?.getBoundingClientRect().right ?? null,
      headingDrawerGap:
        headingWithDrawer === null || drawerLine === null
          ? null
          : drawerLine.getBoundingClientRect().top -
            headingWithDrawer.getBoundingClientRect().bottom,
      horizontalOverflow:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
    };
  });

/**
 * Asserts the one reading axis and the capped document column.
 *
 * @param result - Measurements from {@link measure}.
 * @param label - Viewport name.
 * @param hasEvidence - Whether the wide evidence rail should be visible.
 */
const assertReadingAxis = (result, label, hasEvidence) => {
  assert.equal(result.horizontalOverflow, false, `${label}: the window scrolls sideways`);
  assert.ok(result.titleLeft !== null, `${label}: the document title is not visible`);
  assert.ok(result.editorLeft !== null, `${label}: the editor has no rendered line`);
  assert.ok(
    Math.abs(result.titleLeft - result.editorLeft) <= TOLERANCE,
    `${label}: title and writing do not share one reading axis (${result.titleLeft} / ${result.editorLeft})`,
  );
  assert.ok(result.readingColumn !== null, `${label}: the reading column is missing`);
  assert.ok(
    result.readingColumn.width <= result.expectedMeasure + TOLERANCE,
    `${label}: the reading column grew past ${result.expectedMeasure}px`,
  );
  assert.equal(
    result.sidebarVisible,
    hasEvidence,
    `${label}: the evidence rail has the wrong visibility`,
  );
};

/**
 * Checks the reference-only evidence stream and inline document information.
 *
 * @param result - Measurements from {@link measure}.
 * @param label - Viewport name.
 */
const assertEvidence = (result, label) => {
  assert.equal(result.sidebarMode, 'evidence', `${label}: the evidence stream is not active`);
  assert.equal(result.evidenceStreamCount, 1, `${label}: expected one evidence stream`);
  assert.equal(
    result.documentTabCount,
    0,
    `${label}: the retired document-sidebar tabs are still present`,
  );
  assert.equal(
    result.informationRailCount,
    0,
    `${label}: document information is still rendered as margin cards`,
  );
  assert.equal(
    result.preambleSegmentCount,
    1,
    `${label}: the preamble segment is missing`,
  );
  assert.ok(
    result.inlineDrawerCount >= 1,
    `${label}: no property drawer is shown as inline source`,
  );
  assert.ok(
    result.preambleHeaderLeft !== null &&
      result.preambleHeaderRight !== null &&
      result.preambleSummaryLeft !== null &&
      result.preambleSummaryRight !== null &&
      Math.abs(
        (result.preambleHeaderLeft + result.preambleHeaderRight) / 2 -
          (result.preambleSummaryLeft + result.preambleSummaryRight) / 2,
      ) <= TOLERANCE,
    `${label}: the preamble summary is not centred on its source range`,
  );
  assert.ok(
    result.headingDrawerGap !== null && result.headingDrawerGap <= TOLERANCE,
    `${label}: the heading and its drawer are separated by ${String(result.headingDrawerGap)}px`,
  );

  assert.ok(result.documentMargin !== null, `${label}: the evidence margin is missing`);
  assert.ok(result.readingColumn !== null, `${label}: the reading column is missing`);
  assert.ok(
    Math.abs(result.documentMargin.top - result.readingColumn.top) <= TOLERANCE,
    `${label}: evidence starts at ${result.documentMargin.top}px, not the writing top at ${result.readingColumn.top}px`,
  );
};

try {
  await openNote(noteRoute, '1440px');
  const desktop = await measure();
  assertReadingAxis(desktop, '1440px', true);
  assertEvidence(desktop, '1440px');
  assert.equal(desktop.outlineVisible, true, '1440px: the rail has no document outline');
  assert.ok(
    desktop.railNavTextLeft !== null &&
      desktop.outlineLabelLeft !== null &&
      desktop.activeOutlineTextLeft !== null &&
      Math.abs(desktop.railNavTextLeft - desktop.outlineLabelLeft) <= TOLERANCE &&
      Math.abs(desktop.railNavTextLeft - desktop.activeOutlineTextLeft) <= TOLERANCE,
    `1440px: outline text is off the navigation axis (${desktop.railNavTextLeft}, ${desktop.outlineLabelLeft}, ${desktop.activeOutlineTextLeft})`,
  );

  const preamble = page.getByRole('button', { name: /^展开文档信息/ });
  assert.equal(
    await preamble.isVisible(),
    true,
    '1440px: the preamble has no source disclosure',
  );
  const preambleSummary = page.locator(
    '[data-inline-information-shape="preamble"] [data-source-range-summary]',
  );
  const foldedPreamble = await preambleSummary.boundingBox();
  assert.ok(
    foldedPreamble !== null,
    '1440px: the folded preamble summary has no geometry',
  );
  await preamble.click();
  const expandedPreamble = page.locator(
    '[data-inline-information-shape="preamble"][data-inline-information-expanded="true"]',
  );
  await expandedPreamble.waitFor();
  assert.equal(
    await expandedPreamble.locator('textarea').count(),
    0,
    '1440px: expanded preamble introduced a second textarea editor',
  );
  assert.equal(
    await page
      .getByRole('button', { name: /^收起文档信息/ })
      .getAttribute('aria-expanded'),
    'true',
    '1440px: the preamble source did not expand',
  );
  const openedPreamble = await preambleSummary.boundingBox();
  assert.ok(
    openedPreamble !== null,
    '1440px: the expanded preamble summary has no geometry',
  );
  assert.ok(
    Math.abs(openedPreamble.x - foldedPreamble.x) <= TOLERANCE &&
      Math.abs(openedPreamble.y - foldedPreamble.y) <= TOLERANCE,
    `1440px: the preamble summary moved by ${(
      openedPreamble.x - foldedPreamble.x
    ).toFixed(1)}px, ${(openedPreamble.y - foldedPreamble.y).toFixed(1)}px while opening`,
  );
  const preambleGap = await preambleSummary.evaluate(
    (node) => getComputedStyle(node).boxShadow,
  );
  assert.match(
    preambleGap,
    /0px 0px 0px 8px/,
    '1440px: the preamble has no clearance around its frame gap',
  );
  await page.getByRole('button', { name: /^收起文档信息/ }).click();
  await page
    .locator(
      '[data-inline-information-shape="preamble"][data-inline-information-expanded="false"]',
    )
    .waitFor();
  const closedPreamble = await preambleSummary.boundingBox();
  assert.ok(
    closedPreamble !== null,
    '1440px: the folded preamble summary has no geometry after closing',
  );
  assert.ok(
    Math.abs(closedPreamble.x - foldedPreamble.x) <= TOLERANCE &&
      Math.abs(closedPreamble.y - foldedPreamble.y) <= TOLERANCE,
    `1440px: the preamble summary moved by ${(
      closedPreamble.x - foldedPreamble.x
    ).toFixed(1)}px, ${(closedPreamble.y - foldedPreamble.y).toFixed(1)}px while closing`,
  );

  /*
   * A drawer's chip must keep one position across disclosure. The expanded
   * frame also has to overhang the prose equally on both sides without changing
   * the measured text width, and the opener/closer fills fade the rule under
   * their labels.
   */
  const drawerHeader = page
    .locator('[data-inline-document-source="drawer"] [data-source-range-header]')
    .first();
  await drawerHeader.waitFor();
  const collapsedDrawer = await drawerHeader.boundingBox();
  assert.ok(collapsedDrawer !== null, '1440px: the collapsed drawer has no geometry');
  await drawerHeader.click();
  await page.locator('.cm-org-inline-source-drawer').first().waitFor();
  const drawerGeometry = await page.evaluate(() => {
    const line = document.querySelector(
      '.cm-org-inline-source-drawer.cm-org-inline-source-first',
    );
    const marker = line?.querySelector('.cm-org-source-region-marker');
    const frame = line === null || line === undefined
      ? null
      : getComputedStyle(line, '::before');
    const markerStyle = marker === null || marker === undefined
      ? null
      : getComputedStyle(marker);
    const markerRect = marker?.getBoundingClientRect();
    return {
      marker:
        markerRect === undefined
          ? null
          : {
              left: markerRect.left,
              top: markerRect.top,
              width: markerRect.width,
              height: markerRect.height,
            },
      frame:
        frame === null
          ? null
          : {
              left: frame.left,
              right: frame.right,
              borderRightWidth: frame.borderRightWidth,
              borderRightStyle: frame.borderRightStyle,
            },
      markerFill:
        markerStyle === null
          ? null
          : {
              backgroundColor: markerStyle.backgroundColor,
              backgroundImage: markerStyle.backgroundImage,
              boxShadow: markerStyle.boxShadow,
            },
    };
  });
  assert.ok(drawerGeometry.marker !== null, '1440px: the expanded drawer chip is missing');
  assert.ok(
    Math.abs(drawerGeometry.marker.left - collapsedDrawer.x) <= TOLERANCE,
    `1440px: the drawer chip moved horizontally by ${(drawerGeometry.marker.left - collapsedDrawer.x).toFixed(1)}px`,
  );
  assert.ok(
    Math.abs(drawerGeometry.marker.top - collapsedDrawer.y) <= TOLERANCE,
    `1440px: the drawer chip jumped vertically by ${(drawerGeometry.marker.top - collapsedDrawer.y).toFixed(1)}px`,
  );
  assert.equal(
    drawerGeometry.frame?.borderRightWidth,
    '1px',
    '1440px: the expanded source frame has no right border',
  );
  assert.equal(
    drawerGeometry.frame?.left,
    '-12px',
    '1440px: the expanded source frame does not overhang its left text edge',
  );
  assert.equal(
    drawerGeometry.frame?.right,
    '-12px',
    '1440px: the expanded source frame does not mirror its left overhang on the right',
  );
  assert.notEqual(
    drawerGeometry.markerFill?.backgroundColor,
    'rgba(0, 0, 0, 0)',
    '1440px: the drawer chip lets the frame rule show through its words',
  );
  assert.equal(
    drawerGeometry.markerFill?.backgroundImage,
    'none',
    '1440px: the drawer chip still fades the frame rule through its words',
  );
  assert.match(
    drawerGeometry.markerFill?.boxShadow ?? '',
    /32px 0px 0px/,
    '1440px: the drawer chip has no clearance around its frame gap',
  );
  await page
    .getByRole('button', { name: /^收起 :PROPERTIES:/ })
    .first()
    .click();
  await page
    .locator('[data-inline-document-source="drawer"][data-inline-document-expanded="false"]')
    .waitFor();

  /*
   * CodeMirror mounts only lines near the viewport. Move through the note until
   * the delimited block is present, then verify that its close control belongs
   * to the opener rather than the heading fold gutter.
   */
  for (let step = 0; step < 8; step += 1) {
    if ((await page.locator('.cm-org-inline-source-block').count()) > 0) {
      break;
    }
    await page.evaluate(() => {
      const scroller = document.querySelector('[data-main-scroll]');
      if (scroller !== null) {
        scroller.scrollTop += 500;
      }
    });
    await page.waitForTimeout(150);
  }
  await page
    .locator('.cm-org-inline-source-block.cm-org-inline-source-first')
    .first()
    .scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const delimitedBlock = await page.evaluate(() => {
    const first = document.querySelector(
      '.cm-org-inline-source-block.cm-org-inline-source-first',
    );
    const last = document.querySelector(
      '.cm-org-inline-source-block.cm-org-inline-source-last',
    );
    return {
      present: first !== null,
      opener:
        first?.querySelector('.cm-org-source-region-marker')?.textContent?.trim() ?? null,
      openerToggle: first?.querySelector('[data-source-range-toggle]') !== null,
      closing:
        last?.querySelector('.cm-org-source-region-end-marker')?.textContent?.trim() ??
        null,
    };
  });
  assert.equal(delimitedBlock.present, true, '1440px: the delimited block did not mount');
  assert.match(
    delimitedBlock.opener ?? '',
    /#\+BEGIN_SRC/,
    '1440px: the delimited block opener is not ordinary source',
  );
  assert.equal(
    delimitedBlock.openerToggle,
    true,
    '1440px: the close control is not on the delimited block opener',
  );
  assert.match(
    delimitedBlock.closing ?? '',
    /#\+END_SRC/,
    '1440px: the delimited block closing line is not ordinary source',
  );
  const expandedBlockChip = await page
    .locator(
      '.cm-org-inline-source-block.cm-org-inline-source-first .cm-org-source-region-marker',
    )
    .first()
    .boundingBox();
  assert.ok(expandedBlockChip !== null, '1440px: the expanded block chip has no geometry');
  await page
    .locator('.cm-org-inline-source-block [data-source-range-toggle]')
    .first()
    .click();
  const collapsedBlockHeader = page
    .locator('[data-inline-document-source="block"] [data-source-range-header]')
    .first();
  await collapsedBlockHeader.waitFor();
  const collapsedBlockChip = await collapsedBlockHeader.boundingBox();
  assert.ok(collapsedBlockChip !== null, '1440px: the collapsed block chip has no geometry');
  assert.ok(
    Math.abs(collapsedBlockChip.x - expandedBlockChip.x) <= TOLERANCE,
    `1440px: the block opener moved horizontally by ${(collapsedBlockChip.x - expandedBlockChip.x).toFixed(1)}px`,
  );
  assert.ok(
    Math.abs(collapsedBlockChip.y - expandedBlockChip.y) <= TOLERANCE,
    `1440px: the block opener jumped vertically by ${(collapsedBlockChip.y - expandedBlockChip.y).toFixed(1)}px`,
  );

  await openNote(referenceRoute, '1440px references');
  const referenceLine = page
    .locator('[data-org-editor] .cm-line', { hasText: '间隔重复' })
    .first();
  await referenceLine.waitFor({ timeout: 10_000 });
  await referenceLine.click();
  await page.waitForTimeout(150);
  const references = await measure();
  assert.equal(
    references.materialInEvidence,
    true,
    '1440px: references are not in the evidence stream',
  );
  assert.equal(
    references.materialConnectorCount,
    0,
    '1440px: a drawn reference connector has returned',
  );
  assert.equal(
    references.materialAnchorCount,
    0,
    '1440px: retired reference anchors are still rendered',
  );
  assert.ok(
    references.materialCardCount > 0,
    '1440px: the reference fixture has no cards',
  );
  const referencePairTarget = await page.evaluate(() => {
    const cards = [
      ...document.querySelectorAll('[data-material-margin] [data-material-card]'),
    ];
    const index = cards.findIndex((card) => {
      const key = card.getAttribute('data-evidence-key');
      if (key === null) {
        return false;
      }
      return (
        [...document.querySelectorAll('[data-evidence-key]')].filter(
          (element) => element.getAttribute('data-evidence-key') === key,
        ).length >= 2
      );
    });
    const card = index < 0 ? null : cards[index];
    return {
      index,
      key: card?.getAttribute('data-evidence-key') ?? null,
    };
  });
  assert.ok(
    referencePairTarget.index >= 0 && referencePairTarget.key !== null,
    '1440px: no visible reference card has a source partner',
  );
  const referenceCard = page
    .locator('[data-material-margin] [data-material-card]')
    .nth(referencePairTarget.index);
  await referenceCard.hover();
  const referencePair = await page.evaluate((key) => {
    const pairs = [
      ...document.querySelectorAll(`[data-evidence-key="${key.replaceAll('"', '\\"')}"]`),
    ];
    return {
      count: pairs.length,
      lit: pairs.filter((element) => element.getAttribute('data-evidence-hovered') === 'true')
        .length,
    };
  }, referencePairTarget.key);
  assert.ok(referencePair.count >= 2, '1440px: the reference card has no source partner');
  assert.equal(
    referencePair.lit,
    referencePair.count,
    '1440px: hovering a reference does not light its source',
  );
  await page.mouse.move(0, 0);
  console.log(
    '✓ 1440px: outline in the rail; references keep hover identity; information stays inline',
  );

  await page.setViewportSize({ width: 1180, height: 820 });
  await openNote(noteRoute, '1180px');
  const mac = await measure();
  assertReadingAxis(mac, '1180px', false);
  assert.equal(mac.outlineVisible, true, '1180px: the rail has no document outline');
  assert.equal(
    await page.getByRole('button', { name: '材料', exact: true }).isVisible(),
    true,
    '1180px: a window-wide viewport lost its material entrance',
  );
  await page.getByRole('button', { name: '材料', exact: true }).click();
  const wideSheet = page.getByRole('dialog', { name: '材料' });
  await wideSheet.waitFor();
  assert.ok(
    (await wideSheet.locator('[data-material-card]').count()) > 0,
    '1180px: the material sheet has no cards',
  );
  await page.keyboard.press('Escape');
  console.log(
    '✓ 1180px: the rail outline stays while the content-width test turns evidence into a sheet',
  );

  await page.setViewportSize({ width: 1024, height: 768 });
  await openNote(noteRoute, '1024px');
  const compact = await measure();
  assertReadingAxis(compact, '1024px', false);
  assert.equal(compact.outlineVisible, true, '1024px: the rail has no document outline');
  assert.equal(
    await page.getByRole('button', { name: '材料', exact: true }).isVisible(),
    true,
    '1024px: the material sheet has no entrance',
  );
  await page.getByRole('button', { name: '材料', exact: true }).click();
  const materialSheet = page.getByRole('dialog', { name: '材料' });
  await materialSheet.waitFor();
  assert.ok(
    (await materialSheet.locator('[data-material-card]').count()) > 0,
    '1024px: the material sheet has no cards',
  );
  await page.keyboard.press('Escape');
  console.log('✓ 1024px: outline stays in the rail and evidence becomes a sheet');

  await page.setViewportSize({ width: 390, height: 844 });
  await openNote(noteRoute, '390px');
  const phone = await measure();
  assertReadingAxis(phone, '390px', false);
  assert.equal(phone.outlineVisible, false, '390px: the desktop outline leaked into the phone');
  assert.equal(
    await page.getByRole('button', { name: '材料', exact: true }).isVisible(),
    true,
    '390px: the phone has no material entrance',
  );
  await page.getByRole('button', { name: '材料', exact: true }).click();
  const phoneSheet = page.getByRole('dialog', { name: '材料' });
  await phoneSheet.waitFor();
  assert.ok(
    (await phoneSheet.locator('[data-material-card]').count()) > 0,
    '390px: the material sheet has no cards',
  );
  await page.keyboard.press('Escape');
  console.log('✓ 390px: the document keeps its measure and evidence opens as a sheet');

  await page.setViewportSize({ width: 1800, height: 1000 });
  await openNote(noteRoute, '1800px');
  const wide = await measure();
  assertReadingAxis(wide, '1800px', true);
  assertEvidence(wide, '1800px');
  assert.ok(wide.main !== null && wide.pageColumn !== null);
  const left = wide.pageColumn.left - wide.main.left;
  const right = wide.main.right - wide.pageColumn.right;
  assert.ok(
    Math.abs(left - right) <= TOLERANCE,
    `1800px: the capped document column is not centred (${left.toFixed(1)} / ${right.toFixed(1)}px)`,
  );
  console.log('✓ 1800px: the document column stops growing and stays centred');

  console.log('\nDocument margins: one reading axis, one evidence stream ✓');
} finally {
  await browser.close();
}
