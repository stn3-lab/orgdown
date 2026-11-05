#!/usr/bin/env node
/**
 * A control that waits for a pointer has to exist for a finger (`ADR-0123`).
 *
 * The rule is written in the interface's own stylesheet: several controls are
 * revealed on hover — an entry's commands, a day's fold chevron, a tab's close
 * button — because a stream that wears a toolbar per row turns reading into
 * scanning a toolbar (`ADR-0034`). A touch screen has no hover to give, so on a
 * device that reports `(hover: none)` the controls are simply always there.
 *
 * Whether that is true is not a question a jsdom test can answer: it is a
 * question about a **media query**, which needs a browser that reports what a
 * finger reports. So the probe opens the same screen twice — once with a mouse
 * and once with a touch screen — and reads the computed opacity of an entry
 * card's command row:
 *
 * | Shape | Before anything is touched | After the card is hovered |
 * | :--- | :--- | :--- |
 * | mouse | `0` (the rule is what hides it) | `1` |
 * | touch | `1` | `1` |
 *
 * The mouse half is the control, and it is half the measurement: a stylesheet
 * that simply stopped hiding the row would pass the touch half and fail this
 * one, and "the controls are always visible" would be a different product.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/touch-affordance-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/**
 * Finds the first entry whose command row participates in the hover rule and
 * whose whole row is already inside the viewport.
 *
 * A selected entry deliberately hides its commands, so picking the first entry
 * in the DOM would sometimes measure a row that is meant to stay absent. The
 * journal opens at the live end, so the first entry in the DOM is also usually
 * thousands of pixels above the viewport; Playwright's hover does not reliably
 * bring an element inside a nested scrollport when that element is far outside
 * the window. Measuring a row that is already visible keeps the question about
 * the hover rule rather than about pointer scrolling.
 *
 * @param page - The page a probe is driving.
 * @returns The entry and its command row.
 */
const visibleCommandRow = async (page) => {
  const entries = page.locator('[data-entry-id]');
  const index = await entries.evaluateAll((elements) =>
    elements.findIndex((element) => {
      const command = element.querySelector('[data-hover-affordance]');
      if (command === null || command.classList.contains('invisible')) {
        return false;
      }
      const rect = element.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= window.innerHeight;
    }),
  );
  if (index < 0) {
    throw new Error('时间线里没有一整条已经进入视口、可以悬停的记录。');
  }
  const entry = entries.nth(index);
  const row = entry.locator('[data-hover-affordance]').first();
  await row.waitFor({ timeout: 30_000 });
  return { entry, row };
};

/** The opacity of the first entry card's command row. */
const commandRowOpacity = async (row) => {
  return Number(await row.evaluate((element) => getComputedStyle(element).opacity));
};

/**
 * Puts the pointer inside an entry without letting Playwright scroll it again.
 *
 * `locator.hover()` scrolls the nested journal scrollport before it moves the
 * mouse, so the row can land somewhere other than the coordinates it measured.
 * Reading the box after the probe has selected a visible row and moving to its
 * quiet top-left corner measures the hover rule itself.
 *
 * @param page - The page a probe is driving.
 * @param entry - An entry already inside the viewport.
 */
const hoverVisibleEntry = async (page, entry) => {
  const box = await entry.boundingBox();
  if (box === null) {
    throw new Error('选中的记录没有可见区域，无法测量悬停。');
  }
  await page.mouse.move(box.x + Math.min(24, box.width / 4), box.y + Math.min(20, box.height / 4));
};

/* 1. A mouse: hidden until the pointer is on the card. */
{
  const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const command = await visibleCommandRow(page);
    const before = await commandRowOpacity(command.row);
    if (before !== 0) {
      throw new Error(`鼠标下卡片命令一开始就看得见（opacity ${before}）：隐藏它们的规则不在了。`);
    }

    await hoverVisibleEntry(page, command.entry);
    await page.waitForTimeout(300);
    const hovered = await commandRowOpacity(command.row);
    if (hovered !== 1) {
      throw new Error(`鼠标悬停之后命令没有出现（opacity ${hovered}）。`);
    }
    console.log(`鼠标：卡片命令 opacity ${before} → 悬停 ${hovered}（悬停才出现）`);
  } finally {
    await browser.close();
  }
}

/* 2. A touch screen: there, before anything is touched. */
{
  const { browser, page } = await openPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const reports = await page.evaluate(() => ({
      hoverNone: window.matchMedia('(hover: none)').matches,
      coarse: window.matchMedia('(pointer: coarse)').matches,
    }));
    if (!reports.hoverNone) {
      throw new Error('这台模拟设备没有报告 (hover: none)，这一半量不到东西。');
    }

    const command = await visibleCommandRow(page);
    const onScreen = await commandRowOpacity(command.row);
    if (onScreen !== 1) {
      throw new Error(`触摸屏上卡片命令看不见（opacity ${onScreen}）：手指够不到它们。`);
    }
    console.log(`触摸屏：hover:none=${reports.hoverNone} pointer:coarse=${reports.coarse}，卡片命令 opacity ${onScreen}（不用悬停就在）`);
  } finally {
    await browser.close();
  }
}
