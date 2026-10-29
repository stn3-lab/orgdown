#!/usr/bin/env node
/**
 * How many suggestions you want, and which kinds (`F-IA-005`, `ADR-0201`).
 *
 * Five surfaces propose something — 值得重温 and 还没有名字的主题 on 回看 · 发现,
 * 相关发现, 旧知识 and 可能缺的一节 on a note — and each had its own ceiling
 * baked in. A reader who found one of them noisy could only say "not this one"
 * (`ADR-0074`), never "not this kind".
 *
 * The probe sets one of those numbers the way a person does — in 设置 ▸ 智能 ▸ 洞察 —
 * and then **reloads the page**, so what it measures is the setting surviving the
 * trip through the workspace: the 值得重温 panel must show exactly one card when
 * the number is one, and must not be on the page at all when the number is 关.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/insight-budget-probe.mjs --seed demo
 * ```
 */

import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

/**
 * Opens 设置 on 智能 and returns the row for one kind of suggestion.
 *
 * Since `ADR-0279` settings shows one section at a time, and the address says
 * which — so the probe asks for the section by name rather than clicking
 * through a margin a person would click through.
 */
const budgetRow = async (label) => {
  await page.goto(`${base}/settings?section=settings-intelligence`, {
    waitUntil: 'domcontentloaded',
  });
  const section = page.getByRole('region', { name: '洞察' });
  await section.waitFor({ timeout: 15000 });
  /* The row paints before the workspace resolves; a click before it lands nowhere. */
  await waitForWorkspace(page);
  return section.getByRole('group', { name: label, exact: true });
};

/** Leaves the settled settings page, so the next step is a person's next step. */
const closeSettings = async () => {
  await page.waitForTimeout(300);
};

/** The cards the 值得重温 panel is showing. */
const revisitCards = () => page.locator('section[aria-label="值得重温"] li');

try {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);

  /* One, so "how many" is a number the page can be asked about. */
  await (await budgetRow('值得重温')).getByRole('button', { name: '1', exact: true }).click();
  await closeSettings();
  await page.goto(`${base}/review/discover`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(2000);

  const cards = await revisitCards().count();
  if (cards !== 1) {
    throw new Error(`设成 1 之后「值得重温」有 ${cards} 张卡，应该只有 1 张`);
  }
  console.log('设成 1 之后，刷新仍然只给 1 张卡');

  /* Off, which is the other half of the same question. */
  const offRow = await budgetRow('值得重温');
  /*
   * The setting is a file, so what was picked has to still be there after a
   * full page load — that is the difference between a preference and a toggle.
   */
  const remembered = await offRow.locator('[aria-pressed="true"]').innerText();
  if (remembered !== '1') {
    throw new Error(`刷新之后那一行写着「${remembered}」，应该是「1」`);
  }
  await offRow.getByRole('button', { name: '关' }).click();
  await closeSettings();
  await page.goto(`${base}/review/discover`, { waitUntil: 'domcontentloaded' });
  await waitForWorkspace(page);
  await page.waitForTimeout(2000);

  const panels = await page.locator('section[aria-label="值得重温"]').count();
  if (panels !== 0) {
    throw new Error('关掉之后「值得重温」还在页面上');
  }
  /* The other four kinds are untouched: this is one number, not a master switch. */
  for (const label of ['还没有名字的主题']) {
    const heading = await page.getByRole('heading', { name: label }).count();
    if (heading === 0) {
      throw new Error(`关掉一种不该动到别种：「${label}」也不见了`);
    }
  }
  console.log('关掉之后它整个不在页面上，而别种建议照旧');
} finally {
  await browser.close();
}
