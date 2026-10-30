#!/usr/bin/env node
/**
 * 光阴 is one page, read top to bottom (`ADR-0288`).
 *
 * The calendar, the weekly count and the statistics used to be three readings
 * of one place, with tabs between them and the calendar kept in a reading of
 * its own. This probe holds the composition the merge is for — the things a
 * screenshot shows and a unit test cannot:
 *
 * * the page is named once (one `h1`, 光阴) and carries no view tabs;
 * * the sections stand in the order the page argues: this week's three
 *   numbers, the cumulative four, the time report, the heatmap, the tags, and
 *   the calendar after them — the answer first, the detail under it;
 * * the AI proposals the old 整理 and 发现 views carried are not on the page;
 * * nothing scrolls sideways, at a desk window or a laptop one.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/insight-page-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** Whether the document scrolls sideways, which no desk screen should. */
const horizontalOverflow = () =>
  document.documentElement.scrollWidth - document.documentElement.clientWidth;

/** What the page says, and in which order it says it. */
const readComposition = () => {
  const headings = [...document.querySelectorAll('h1')].map((node) =>
    (node.textContent ?? '').trim(),
  );
  const tabs = document.querySelectorAll('nav[aria-label="回看视图"]').length;
  const sections = [...document.querySelectorAll('[data-content-surface]')].map((node) => ({
    name: node.getAttribute('data-content-surface'),
    top: node.getBoundingClientRect().top + window.scrollY,
  }));
  const week = document.querySelector('[role="group"][aria-label="本周"]');
  const cells =
    week === null
      ? []
      : [...week.children].map((cell) => ({
          value: (cell.querySelector('p')?.textContent ?? '').trim(),
          label: (cell.querySelectorAll('p')[1]?.textContent ?? '').trim(),
        }));
  return {
    headings,
    tabs,
    sections,
    week:
      week === null
        ? null
        : { cells, top: week.getBoundingClientRect().top + window.scrollY },
  };
};

const { browser, page } = await openPage({ viewport: { width: 1440, height: 900 } });

try {
  const response = await page.goto(`${base}/insight`, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, '光阴：页面没有打开');
  await waitForWorkspace(page);
  await page.waitForTimeout(1500);

  const page1 = await page.evaluate(readComposition);
  assert.deepEqual(page1.headings, ['光阴'], '光阴：页面应当只有一个标题（光阴）');
  assert.equal(page1.tabs, 0, '光阴：不该再有视图页签');
  assert.equal(await page.evaluate(horizontalOverflow), 0, '光阴：横向溢出了');

  // This week: three numbers, each the name the page gave it.
  assert.ok(page1.week !== null, '光阴：没有本周这一行');
  assert.equal(page1.week.cells.length, 3, '光阴：本周这一行应当有三个数字');
  assert.deepEqual(
    page1.week.cells.map((cell) => cell.label),
    ['随记', '计时', '到期'],
    '光阴：三个数字的名字',
  );
  console.log(
    `本周 — ${page1.week.cells.map((cell) => `${cell.label} ${cell.value}`).join(' · ')}`,
  );

  /*
   * The order is the argument: the answer, then the materials it was counted
   * from, then the calendar underneath. A calendar above the numbers would
   * make the page open on its detail.
   */
  const order = page1.sections.map((section) => section.name);
  const expected = ['metrics', 'time-report', 'activity', 'tag-vocabulary', 'calendar'];
  const positions = expected.map((name) => order.indexOf(name));
  for (const [index, position] of positions.entries()) {
    assert.notEqual(position, -1, `光阴：少了 ${expected[index]} 这一块（实际：${order.join(' → ')}）`);
    if (index > 0) {
      assert.ok(
        page1.sections[positions[index - 1]].top < page1.sections[position].top,
        `光阴：${expected[index - 1]} 应当在 ${expected[index]} 之上（实际：${order.join(' → ')}）`,
      );
    }
  }
  assert.ok(
    page1.week.top < page1.sections[positions[0]].top,
    '光阴：本周这一行应当在累计之上',
  );
  console.log(`顺序 — 本周 → ${expected.join(' → ')}`);

  // The AI proposals went with the views that showed them.
  for (const gone of ['review-proposals', 'review-unused', 'revisits', 'emerging-themes']) {
    assert.equal(
      order.includes(gone),
      false,
      `光阴：${gone} 是整理/发现的旧区块，不应还在页面上`,
    );
  }
  console.log('整理与发现的提议：不在页面上 ✓');

  // A laptop window: the same composition, nothing pushed off the screen.
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(`${base}/insight`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(horizontalOverflow), 0, '光阴（1024）：横向溢出了');

  console.log('\n光阴：一个标题、没有页签、统计在上、日历在下 ✓');
} finally {
  await browser.close();
}
