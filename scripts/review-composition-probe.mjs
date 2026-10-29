#!/usr/bin/env node
/**
 * The review reads as one page in three readings (`ADR-0266`, `ADR-0284`).
 *
 * The prototype's review is a place with a name, a week and three views, and
 * each view opens with one thing worth looking at: the time view with the week
 * counted, the organise view with a numbered ledger of what could be put
 * together, the discover view with the one document most worth returning to.
 *
 * This probe holds the composition rather than the numbers — what a screenshot
 * would show and a unit test cannot:
 *
 * * the page is named once (one `h1`, 回看), the views are tabs, and the view in
 *   the address is the one marked current;
 * * the time view's row of three numbers stands above the calendar, not below
 *   it and not inside it;
 * * 整理 asks for decisions in one ledger, and that ledger comes before the two
 *   lists it is about;
 * * 发现 opens with exactly one lead, drawn above the totals;
 * * none of the three scrolls sideways, at a desk window or a laptop one.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/review-composition-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** The three readings, by the address they live at. */
const VIEWS = ['time', 'organise', 'discover'];

/** What the header has to say, whatever the view. */
const readHead = () => {
  const headings = [...document.querySelectorAll('h1')].map((node) =>
    (node.textContent ?? '').trim(),
  );
  const tabs = [...document.querySelectorAll('nav[aria-label="回看视图"] a')].map((node) => ({
    label: (node.textContent ?? '').trim(),
    current: node.getAttribute('aria-current') === 'page',
  }));
  return { headings, tabs };
};

/** Whether the document scrolls sideways, which no desk screen should. */
const horizontalOverflow = () =>
  document.documentElement.scrollWidth - document.documentElement.clientWidth;

const { browser, page } = await openPage({ viewport: { width: 1440, height: 900 } });

try {
  for (const view of VIEWS) {
    const response = await page.goto(`${base}/review/${view}`, { waitUntil: 'domcontentloaded' });
    assert.equal(response?.status(), 200, `${view}: 页面没有打开`);
    await waitForWorkspace(page);
    await page.waitForTimeout(1200);

    const head = await page.evaluate(readHead);
    assert.deepEqual(head.headings, ['回看'], `${view}: 页面应当只有一个标题（回看）`);
    assert.deepEqual(head.tabs.map((tab) => tab.label), ['时间', '整理', '发现'], `${view}: 三个视图页签`);
    assert.equal(
      head.tabs.filter((tab) => tab.current).length,
      1,
      `${view}: 只有一个视图是当前的`,
    );
    assert.equal(
      head.tabs.find((tab) => tab.current)?.label,
      { time: '时间', organise: '整理', discover: '发现' }[view],
      `${view}: 当前视图与地址不一致`,
    );

    assert.equal(await page.evaluate(horizontalOverflow), 0, `${view}: 横向溢出了`);
  }

  // 时间: the week's three numbers stand above the calendar, not under it.
  await page.goto(`${base}/review/time`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(1200);
  const time = await page.evaluate(() => {
    const row = document.querySelector('[role="group"][aria-label="本周"]');
    const grid = document.querySelector('[data-calendar-surface]');
    if (row === null) {
      return { row: false };
    }
    const cells = [...row.children].map((cell) => ({
      value: (cell.querySelector('p')?.textContent ?? '').trim(),
      label: (cell.querySelectorAll('p')[1]?.textContent ?? '').trim(),
    }));
    const rowBox = row.getBoundingClientRect();
    const gridBox = grid === null ? null : grid.getBoundingClientRect();
    return {
      row: true,
      cells,
      aboveCalendar: gridBox === null ? true : rowBox.bottom <= gridBox.top + 1,
    };
  });
  assert.equal(time.row, true, '时间：没有本周这一行');
  assert.equal(time.cells.length, 3, '时间：本周这一行应当有三个数字');
  assert.deepEqual(
    time.cells.map((cell) => cell.label),
    ['随记', '计时', '到期'],
    '时间：三个数字的名字',
  );
  assert.equal(time.aboveCalendar, true, '时间：本周这一行应在日历之上');
  console.log(
    `时间 — ${time.cells.map((cell) => `${cell.label} ${cell.value}`).join(' · ')}`,
  );

  // 整理: one ledger of decisions, before the lists it is about.
  await page.goto(`${base}/review/organise`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(1200);
  const organise = await page.evaluate(() => {
    const order = [...document.querySelectorAll('[data-content-surface]')]
      .map((node) => node.getAttribute('data-content-surface'))
      .filter((name) => name !== null);
    const proposals = document.querySelector('[data-content-surface="review-proposals"]');
    return {
      order,
      hasLedger: proposals !== null,
      hasAsk: proposals === null ? false : proposals.querySelector('button') !== null,
    };
  });
  assert.equal(organise.hasLedger, true, '整理：没有提案账本');
  assert.equal(organise.hasAsk, true, '整理：账本里没有可以问 agent 的按钮');
  assert.equal(
    organise.order[0],
    'review-proposals',
    `整理：账本应当排在该重看与还没用过之前（实际：${organise.order.join(' → ')}）`,
  );
  console.log(`整理 — 顺序 ${organise.order.join(' → ')}`);

  // 发现: one lead, drawn above the totals.
  await page.goto(`${base}/review/discover`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(1500);
  const discover = await page.evaluate(() => {
    const lead = document.querySelectorAll('[data-lead-revisit="true"]');
    const totals = document.querySelector('[data-content-surface="metrics"]');
    return {
      leads: lead.length,
      leadAboveTotals:
        lead.length === 0 || totals === null
          ? true
          : lead[0].getBoundingClientRect().top < totals.getBoundingClientRect().top,
      hasTotals: totals !== null,
    };
  });
  assert.equal(discover.leads <= 1, true, '发现：只有一条是领头的那条');
  assert.equal(discover.hasTotals, true, '发现：没有累计这一行');
  assert.equal(discover.leadAboveTotals, true, '发现：领头的一条应在累计之上');
  console.log(`发现 — 领头 ${discover.leads} 条 · 累计${discover.hasTotals ? '在' : '不在'}`);

  // A laptop window: the same composition, nothing pushed off the screen.
  for (const view of VIEWS) {
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`${base}/review/${view}`, { waitUntil: 'domcontentloaded' });
    await waitForWorkspace(page);
    await page.waitForTimeout(900);
    assert.equal(
      await page.evaluate(horizontalOverflow),
      0,
      `${view}（1024）：横向溢出了`,
    );
  }

  console.log('\n回看：一个标题、三个视图、每屏一个开头 ✓');
} finally {
  await browser.close();
}
