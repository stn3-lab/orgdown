#!/usr/bin/env node
/**
 * Whether live preview keeps pointer, caret and projection in one document.
 *
 * The old editor mounted source and preview faces together and translated
 * pointer coordinates between them. This probe asks the browser the questions
 * that exposed that split:
 *
 * 1. clicking a drawn link puts the caret on the line under the pointer;
 * 2. the clicked element becomes source instead of revealing a second face;
 * 3. the old face-switching classes never return.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/live-preview-stability-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/** The visible line holding the browser selection. */
const activeLine = () =>
  page.evaluate(() => {
    const selection = window.getSelection();
    const node = selection?.anchorNode;
    const element = node instanceof Element ? node : node?.parentElement;
    const line = element?.closest('.cm-line');
    if (line === null || line === undefined) {
      return null;
    }
    const rect = line.getBoundingClientRect();
    return {
      text: line.textContent ?? '',
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
    };
  });

/** Asserts the old two-face projection never appears. */
const assertSingleProjection = async () => {
  const splitFaces = await page.locator(
    '[data-org-editor] .cm-org-source-face, [data-org-editor] .cm-org-preview-retired',
  ).count();
  assert.equal(splitFaces, 0, 'the editor mounted source and preview faces together');
};

try {
  await page.goto(`${base}/notes/${encodeURIComponent('间隔重复')}`, {
    waitUntil: 'domcontentloaded',
  });
  await waitForWorkspace(page);
  await page.locator('[data-org-editor] .cm-content').waitFor({ state: 'visible' });

  await page.locator('[data-org-editor] .cm-line:visible').first().click();
  await page.keyboard.press('Meta+ArrowDown');
  await page.waitForTimeout(300);

  const linkLine = page
    .locator('[data-org-editor] .cm-line:visible')
    .filter({ hasText: '排期见' })
    .first();
  await linkLine.scrollIntoViewIfNeeded();
  await linkLine.waitFor({ state: 'visible' });
  const link = linkLine.locator('[data-org-link]').filter({ hasText: '周回顾' }).first();
  await link.scrollIntoViewIfNeeded();
  await link.waitFor({ state: 'visible' });
  await assertSingleProjection();

  const linkBox = await link.boundingBox();
  assert.ok(linkBox !== null, 'the rendered link has no box to click');
  const clickedY = linkBox.y + linkBox.height / 2;

  /*
   * This click starts on a replacement widget. CodeMirror has to map it with
   * the same layout it uses for the caret; no application coordinate bridge is
   * involved.
   */
  await page.mouse.click(linkBox.x + linkBox.width / 2, clickedY);
  await page.waitForTimeout(100);

  const clickedLine = await activeLine();
  assert.ok(clickedLine !== null, 'clicking the rendered line left no caret line');
  assert.match(clickedLine.text, /排期见/u);
  assert.ok(
    clickedY >= clickedLine.top && clickedY <= clickedLine.bottom,
    `the pointer was at y=${clickedY}, but the caret line is ${clickedLine.top}-${clickedLine.bottom}`,
  );
  assert.match(
    clickedLine.text,
    /\[\[orgdown:\/\/note\/周回顾\]\[周回顾\]\]/u,
    'the clicked range did not reveal its real source',
  );
  await assertSingleProjection();
  console.log('✓ 点击渲染链接后，光标与源码投影都落在指针所在行');

  const otherLine = page
    .locator('[data-org-editor] .cm-line:visible')
    .filter({ hasText: '#读书 #读书/技术' })
    .first();
  await otherLine.scrollIntoViewIfNeeded();
  const otherBox = await otherLine.boundingBox();
  assert.ok(otherBox !== null, 'the ordinary line has no box to click');
  const otherY = otherBox.y + otherBox.height / 2;
  await page.mouse.click(otherBox.x + otherBox.width / 2, otherY);
  await link.waitFor({ state: 'visible' });
  const ordinaryLine = await activeLine();
  assert.ok(ordinaryLine !== null, 'clicking an ordinary line left no caret line');
  assert.match(ordinaryLine.text, /#读书 #读书\/技术/u);
  assert.ok(
    otherY >= ordinaryLine.top && otherY <= ordinaryLine.bottom,
    `the pointer was at y=${otherY}, but the caret line is ${ordinaryLine.top}-${ordinaryLine.bottom}`,
  );
  await assertSingleProjection();
  console.log('✓ 滚动后点击普通行，光标仍与指针同高，并恢复单一绘制投影');
} finally {
  await browser.close();
}

console.log('实时预览只有一个投影，指针、光标和源码位置一致。');
