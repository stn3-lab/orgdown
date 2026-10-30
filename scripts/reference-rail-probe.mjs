#!/usr/bin/env node
/**
 * What a note quotes stands beside the line that quotes it (`ADR-0290`).
 *
 * The note used to have a 引用 reading of its own, and its cards were grouped by
 * section, so a reader still matched a citation to a sentence by memory. This
 * probe holds what a screenshot shows and a unit test cannot — that the rail is
 * measured against the editor that is actually on the page:
 *
 * * the note has two readings, 正文 and 画布, and no 引用;
 * * a card's top is the top of the line it names (within 8px), measured from the
 *   editor's own rendered lines;
 * * scrolling the page moves the mark to the reference nearest the middle;
 * * `?view=annotations` from an older link lands on the body;
 * * nothing scrolls sideways.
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

/** A demo note whose references sit on several lines, near the top and the foot. */
const NOTE = encodeURIComponent('技术调研');

/**
 * The rail, its cards, and where the editor draws the line each card names.
 *
 * A card is matched to its line by the label it shows, because the editor only
 * renders the lines in its viewport: `data-reference-line` is the document's own
 * numbering, and `.cm-line` elements are not.
 */
const readRail = () => {
  const rail = document.querySelector('aside[aria-label="引用"]');
  const editor = document.querySelector('[data-org-editor]');
  const rendered = [...(editor?.querySelectorAll('.cm-line') ?? [])];
  const cards = [...document.querySelectorAll('[data-reference-line]')].map((card) => {
    const label = (card.querySelector('span')?.textContent ?? '').trim();
    const line = rendered.find((node) => (node.textContent ?? '').includes(label));
    const box = card.getBoundingClientRect();
    return {
      line: Number(card.getAttribute('data-reference-line')),
      top: box.top,
      bottom: box.bottom,
      label,
      lineTop: line === undefined ? null : line.getBoundingClientRect().top,
      active: card.getAttribute('data-active') === 'true',
    };
  });
  const views = [...document.querySelectorAll('[aria-label="文稿视图"] a')].map((link) =>
    (link.textContent ?? '').trim(),
  );
  return {
    views,
    rail: rail !== null,
    count: rail === null ? 0 : (rail.querySelector('.tabular-nums')?.textContent ?? '').trim(),
    cards,
    crowded: [...document.querySelectorAll('button')].some((button) =>
      (button.textContent ?? '').startsWith('更多'),
    ),
    oldList: document.querySelector('[aria-label="本文引用"]') !== null,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
};

const { browser, page } = await openPage({ viewport: { width: 1440, height: 640 } });

try {
  const response = await page.goto(`${base}/notes/${NOTE}`, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, '引用栏：文稿没有打开');
  await waitForWorkspace(page);
  await page.waitForTimeout(1200);

  const top = await page.evaluate(readRail);

  assert.deepEqual(top.views, ['正文', '画布'], '引用栏：文稿应当只有正文与画布两种读法');
  assert.equal(top.rail, true, '引用栏：没有引用栏');
  assert.equal(top.oldList, false, '引用栏：页脚不该再有「本文引用」列表');
  assert.equal(top.overflow, 0, '引用栏：横向溢出了');
  assert.ok(top.cards.length > 0, '引用栏：一张卡片都没有');
  console.log(`读法 — ${top.views.join(' · ')}；引用 ${top.count} 处，画在行上的 ${top.cards.length} 张`);

  /*
   * A card is on its line. Only the cards whose line is rendered can be
   * compared; the rail counts the rest at the edges instead of drawing them.
   */
  const comparable = top.cards.filter((card) => card.lineTop !== null);
  assert.ok(comparable.length > 0, '引用栏：没有一张卡片能和正文的行对上');
  for (const card of comparable) {
    assert.ok(
      Math.abs(card.top - card.lineTop) <= 8,
      `引用栏：「${card.label}」离第 ${card.line + 1} 行有 ${Math.round(card.top - card.lineTop)}px`,
    );
  }
  console.log(
    `贴线 — ${comparable.map((card) => `第 ${card.line + 1} 行 ${Math.round(card.top - card.lineTop)}px`).join(' · ')}`,
  );

  // Two references on adjacent lines cannot both sit on their lines with a 52px
  // card; the one that cannot is counted instead of drawn away from its sentence.
  assert.ok(top.crowded, '引用栏：挤在一起的引用应当收进「更多」');

  const activeAtTop = top.cards.find((card) => card.active)?.line ?? null;

  /*
   * The mark follows the reader: arriving at the reference at the foot of the
   * note moves the mark to it. The rail follows the page rather than its own
   * scrollbar. The workspace's other sections below the note are not the
   * document, so the page's own end would leave the whole note above the
   * window; the line is centred instead.
   */
  await page.evaluate(() => {
    const scroller = document.querySelector('[data-main-scroll]');
    if (scroller !== null) {
      scroller.scrollTop += 400;
    }
  });
  await page.waitForTimeout(300);
  const centred = await page.evaluate(() => {
    const scroller = document.querySelector('[data-main-scroll]');
    const line = [...document.querySelectorAll('[data-org-editor] .cm-line')].find((node) =>
      (node.textContent ?? '').includes('技术调研报告'),
    );
    if (scroller === null || line === undefined) {
      return false;
    }
    const frame = scroller.getBoundingClientRect();
    const box = line.getBoundingClientRect();
    scroller.scrollTop += box.top - frame.top - frame.height / 2;
    return true;
  });
  assert.equal(centred, true, '引用栏：找不到页脚那条引用所在的行');
  await page.waitForTimeout(600);

  const bottom = await page.evaluate(readRail);
  const activeAtBottom = bottom.cards.find((card) => card.active)?.line ?? null;
  assert.notEqual(activeAtBottom, null, '引用栏：滚到页脚后没有高亮任何引用');
  assert.notEqual(
    activeAtBottom,
    activeAtTop,
    `引用栏：滚动后高亮没有换卡（一直是第 ${String(activeAtTop)} 行）`,
  );
  assert.equal(bottom.overflow, 0, '引用栏（页脚）：横向溢出了');
  console.log(`跟随 — 第 ${String(activeAtTop)} 行 → 第 ${String(activeAtBottom)} 行`);

  /*
   * 引用 is no longer a reading of its own (`ADR-0290`), so the address that
   * named it opens the body — and the editor is the body.
   */
  await page.goto(`${base}/notes/${NOTE}?view=annotations`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(800);
  const redirected = await page.evaluate(() => ({
    search: window.location.search,
    editor: document.querySelector('[data-org-editor]') !== null,
    rail: document.querySelector('aside[aria-label="引用"]') !== null,
  }));
  assert.equal(redirected.search.includes('view=annotations'), false, '旧「引用」地址没有落到正文');
  assert.equal(redirected.editor, true, '旧「引用」地址打开的不是正文');
  assert.equal(redirected.rail, true, '正文里的引用栏不见了');
  console.log('旧地址 — ?view=annotations → 正文 ✓');

  console.log('\n引用栏：贴线、跟随、旧地址落回正文 ✓');
} finally {
  await browser.close();
}
