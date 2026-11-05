#!/usr/bin/env node
/**
 * Can a note be written in a window too short for its title? (`ADR-0301`)
 *
 * The old note header grew with the note's name and stuck above the writing. A
 * phone with the keyboard up is 300–420 pixels tall, so a long title could fill
 * the window and leave no scroll position from which the editor was reachable.
 * The document no longer has a command strip (`ADR-0301`); this probe proves a
 * long title still cannot become a lid over the editor.
 *
 * So this probe makes a note with a name longer than the window and then asks the
 * only question that settles it: **can a character be typed?**
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/short-window-probe.mjs --seed demo
 * ```
 */

import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

/** A title no phone can show in one line, or in three. */
const LONG_TITLE =
  '关于间隔重复这件事我在读完那本书之后想明白的几件事以及它们和每周复盘之间的真正关系（草稿第二版）';

/** The heights to survive: a phone, and the same phone with the keyboard up. */
const HEIGHTS = [420, 300];

const { browser, page } = await openPage({ viewport: { width: 320, height: 640 } });
try {
  // Make the note the way a user does: type the title, press Enter.
  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.getByLabel('新文稿标题').click();
  await page.keyboard.type(LONG_TITLE);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);

  for (const height of HEIGHTS) {
    await page.setViewportSize({ width: 320, height });
    await page.waitForTimeout(500);
    /*
     * Each height starts where a reader does — at the top of the page. The
     * previous pass left the work area scrolled a little past the writing, and a
     * probe that only scrolls downwards would be measuring that scroll rather
     * than whether a caret can be put in the note at this size.
     */
    await page.evaluate(() => {
      const scroller = document.querySelector('[data-main-scroll]');
      if (scroller !== null) {
        scroller.scrollTop = 0;
      }
    });
    await page.waitForTimeout(200);

    /*
     * The user's own gesture, in small steps: the wheel over the page scrolls
     * whichever column is under the pointer, and this stops as soon as the
     * writing sits where a caret can land.
     */
    await page.mouse.move(160, Math.round(height / 2));
    let landing = null;
    for (let step = 0; step < 20 && landing === null; step += 1) {
      landing = await page.evaluate(() => {
        const editor = document.querySelector('.cm-editor');
        const box = editor?.getBoundingClientRect() ?? null;
        if (box === null) {
          return null;
        }
        const bar = document.querySelector('nav[aria-label="主要去处"]');
        const top = Math.max(0, box.top);
        const bottom = Math.min(
          bar?.getBoundingClientRect().top ?? window.innerHeight,
          box.bottom,
        );
        if (bottom - top < 8) {
          return null;
        }
        const x = Math.round(box.left + box.width / 2);
        const y = Math.round(top + Math.min(10, (bottom - top) / 2));
        const under = document.elementFromPoint(x, y);
        return (editor?.contains(under) ?? false) ? { x, y } : null;
      });
      if (landing === null) {
        await page.mouse.wheel(0, 40);
        await page.waitForTimeout(120);
      }
    }

    if (landing === null) {
      throw new Error(`320×${height}：滚遍了也找不到能落光标的地方`);
    }
    await page.mouse.click(landing.x, landing.y);
    await page.keyboard.type('写');
    await page.waitForTimeout(500);
    const typed = await page
      .locator('.cm-content')
      .innerText()
      .then((text) => text.includes('写'))
      .catch(() => false);
    if (!typed) {
      throw new Error(`320×${height}：点进去了，但敲不进字`);
    }

    const measured = await page.evaluate(() => {
      const commandStrip = document.querySelector('[data-page-toolbar]');
      const editor = document.querySelector('.cm-editor');
      const bar = document.querySelector('nav[aria-label="主要去处"]');
      const barTop = bar?.getBoundingClientRect().top ?? window.innerHeight;
      const editorBox = editor?.getBoundingClientRect() ?? null;
      return {
        hasCommandStrip: commandStrip !== null,
        usable:
          editorBox === null
            ? 0
            : Math.round(
                Math.min(barTop, window.innerHeight) - Math.max(0, editorBox.top),
              ),
      };
    });
    if (measured.hasCommandStrip) {
      throw new Error(`320×${height}：文稿仍然有独立的命令栏`);
    }
    console.log(
      `320×${height}：没有命令栏，光标进得去、字打得出来（可写 ${measured.usable}px）`,
    );
  }
} finally {
  await browser.close();
}
