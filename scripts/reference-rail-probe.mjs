#!/usr/bin/env node
/**
 * The material beside a document belongs to the caret's paragraph (`ADR-0290`).
 *
 * The unit tests prove the grouping rules. This probe proves the relation in
 * the browser, where line measurement, CodeMirror selection and responsive
 * layouts meet:
 *
 * * a material group stays on the paragraph that quotes it;
 * * moving the caret into that paragraph marks its group;
 * * moving the caret into a paragraph with no material marks nothing;
 * * the wide margin, the 800px sheet and the phone sheet all use that same rule;
 * * pointing at either half of an evidence pair lights both halves;
 * * no viewport scrolls sideways.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/reference-rail-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const NOTE = encodeURIComponent('技术调研');
const MATERIAL_LABEL = '间隔重复';
const PLAIN_PARAGRAPH = '要回答的问题';

const { browser, page } = await openPage({ viewport: { width: 1440, height: 900 } });

/**
 * Opens the note and waits for the editor and material model to settle.
 *
 * @param label - The viewport being measured, for useful failures.
 */
const openNote = async (label) => {
  const response = await page.goto(`${base}/notes/${NOTE}`, {
    waitUntil: 'domcontentloaded',
  });
  assert.equal(response?.status(), 200, `${label}: the note did not open`);
  await waitForWorkspace(page);
  await page.locator('[data-org-editor]').waitFor({ timeout: 15_000 });
  await page.waitForFunction(
    () =>
      document.querySelector('[data-material-group]') !== null ||
      [...document.querySelectorAll('button')].some(
        (button) => button.textContent?.trim() === '材料',
      ),
    undefined,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(350);
};

/**
 * Puts the caret in the first rendered line containing some text.
 *
 * @param text - Text unique enough to identify a paragraph.
 * @param label - The viewport being measured.
 */
const putCaretIn = async (text, label) => {
  const line = page.locator('[data-org-editor] .cm-line', { hasText: text }).first();
  await line.waitFor({ timeout: 10_000 });
  await line.click();
  await page.waitForTimeout(150);
  assert.equal(
    await page.evaluate(() => document.activeElement?.closest('[data-org-editor]') !== null),
    true,
    `${label}: clicking the paragraph did not focus the editor`,
  );
};

/**
 * Reads the active material group and its relation to the rendered paragraph.
 *
 * @param scope - A CSS selector for the margin or open sheet.
 * @returns The active group's measurements.
 */
const readActiveGroup = (scope) =>
  page.evaluate((selector) => {
    const root = document.querySelector(selector);
    const groups = [...document.querySelectorAll(`${selector} [data-material-group]`)];
    const active = groups.filter(
      (group) => group.getAttribute('data-active') === 'true',
    );
    const group = active[0] ?? null;
    const cards = group === null
      ? []
      : [...group.querySelectorAll('[data-material-card]')];
    const firstCard = cards[0] ?? null;
    const referenceLines = cards
      .map((card) => Number(card.getAttribute('data-reference-line')))
      .filter((value) => Number.isInteger(value) && value >= 0);
    const referenceLine = referenceLines.length === 0 ? null : Math.min(...referenceLines);
    const rendered =
      referenceLine !== null
        ? document.querySelectorAll('[data-org-editor] .cm-line')[referenceLine] ?? null
        : null;
    return {
      root: root !== null,
      groupCount: groups.length,
      activeCount: active.length,
      activeText: group?.textContent ?? null,
      activeReferenceLine: referenceLine,
      activeTop: group?.getBoundingClientRect().top ?? null,
      activeCardTop: firstCard?.getBoundingClientRect().top ?? null,
      lineTop: rendered?.getBoundingClientRect().top ?? null,
      connectorCount: document.querySelectorAll('[data-material-connector]').length,
      overflow:
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  }, scope);

/** Opens the material sheet at widths where the margin cannot fit. */
const openMaterialSheet = async (label) => {
  const button = page.getByRole('button', { name: '材料', exact: true });
  assert.equal(await button.isVisible().catch(() => false), true, `${label}: no material entrance`);
  await button.click();
  const dialog = page.getByRole('dialog', { name: '材料' });
  await dialog.waitFor();
  return dialog;
};

try {
  await openNote('1440px');
  await putCaretIn(MATERIAL_LABEL, '1440px');
  const desktop = await readActiveGroup('[data-material-margin]');

  assert.equal(desktop.root, true, '1440px: material reading missing from the document sidebar');
  assert.ok(desktop.groupCount > 0, '1440px: no material groups rendered');
  assert.equal(desktop.activeCount, 1, '1440px: the caret paragraph is not the only active group');
  assert.ok(
    desktop.activeText?.includes(MATERIAL_LABEL),
    '1440px: a different paragraph owns the active mark',
  );
  assert.ok(
    desktop.activeCardTop !== null &&
      desktop.lineTop !== null &&
      Math.abs(desktop.activeCardTop - desktop.lineTop) <= 28,
    '1440px: the first material card is not close to its citation line',
  );
  assert.equal(desktop.connectorCount, 0, '1440px: a drawn connector has returned');
  assert.equal(desktop.overflow, 0, '1440px: the page scrolls sideways');
  console.log(
    `✓ 1440px: caret paragraph owns one group · first card ${Math.round(
      desktop.activeCardTop - desktop.lineTop,
    )}px from its citation`,
  );

  const card = page.locator('[data-material-margin] [data-material-card]').first();
  const evidenceKey = await card.getAttribute('data-evidence-key');
  assert.ok(evidenceKey, '1440px: the material card has no evidence identity');
  await card.hover();
  const lit = await page.evaluate((key) => {
    const pairs = [
      ...document.querySelectorAll(`[data-evidence-key="${key.replaceAll('"', '\\"')}"]`),
    ];
    return {
      count: pairs.length,
      lit: pairs.filter((element) => element.getAttribute('data-evidence-hovered') === 'true')
        .length,
    };
  }, evidenceKey);
  assert.ok(lit.count >= 2, '1440px: the evidence card has no source partner');
  assert.equal(lit.lit, lit.count, '1440px: hovering a card does not light its source');
  await page.mouse.move(0, 0);
  console.log('✓ 1440px: one hover lights both halves of the evidence pair');

  await putCaretIn(PLAIN_PARAGRAPH, '1440px');
  const desktopPlain = await readActiveGroup('[data-material-margin]');
  assert.equal(
    desktopPlain.activeCount,
    0,
    '1440px: a paragraph with no material still claims a material group',
  );
  console.log('✓ 1440px: a paragraph with no material marks nothing');

  await page.setViewportSize({ width: 800, height: 700 });
  await openNote('800px');
  await putCaretIn(MATERIAL_LABEL, '800px');
  await openMaterialSheet('800px');
  const mac = await readActiveGroup('[data-material-sheet]');
  assert.ok(mac.groupCount > 0, '800px: the material sheet has no groups');
  assert.equal(mac.activeCount, 1, '800px: the sheet does not share the caret paragraph');
  assert.ok(
    mac.activeText?.includes(MATERIAL_LABEL),
    '800px: the sheet marks the wrong material paragraph',
  );
  assert.equal(mac.overflow, 0, '800px: the sheet scrolls the page sideways');
  console.log('✓ 800px: the material sheet follows the same caret paragraph');

  await page.keyboard.press('Escape');
  await putCaretIn(PLAIN_PARAGRAPH, '800px');
  await openMaterialSheet('800px');
  const macPlain = await readActiveGroup('[data-material-sheet]');
  assert.equal(macPlain.activeCount, 0, '800px: the sheet invents an active paragraph');
  await page.keyboard.press('Escape');
  console.log('✓ 800px: the sheet marks nothing outside a material paragraph');

  await page.setViewportSize({ width: 390, height: 844 });
  await openNote('390px');
  await putCaretIn(MATERIAL_LABEL, '390px');
  await openMaterialSheet('390px');
  const phone = await readActiveGroup('[data-material-sheet]');
  assert.ok(phone.groupCount > 0, '390px: the material sheet has no groups');
  assert.equal(phone.activeCount, 1, '390px: the sheet does not share the caret paragraph');
  assert.ok(
    phone.activeText?.includes(MATERIAL_LABEL),
    '390px: the sheet marks the wrong material paragraph',
  );
  assert.equal(phone.overflow, 0, '390px: the page scrolls sideways');
  console.log('✓ 390px: the material sheet follows the same caret paragraph');

  console.log('\nReference rail: the live line owns its material at 1440, 800 and 390px ✓');
} finally {
  await browser.close();
}
