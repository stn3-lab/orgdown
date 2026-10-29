#!/usr/bin/env node
/**
 * Can a note be written in a window too short for its header? (`ADR-0142`, `ADR-0178`)
 *
 * The 320px sweep found headers that squeezed instead of wrapping. What it left
 * unmeasured is the window *height*: a phone with the keyboard up is 300–420
 * pixels tall, and the note page's header grows with the note's name — thirteen
 * actions and a title the user wrote. Measured before this rule, on a copy of the
 * demo workspace, a 55-character title made the sticky header **419px** tall in a
 * 420px window: the editor could not be scrolled into view, and nothing could be
 * typed into it at all.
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
      /*
       * A reminder can arrive over the writing while the probe runs
       * (`ReminderNotice`). It is a notice rather than the header, and it can be
       * put away, so it is put away before the measurement — otherwise the
       * probe would be measuring a layer that the reader can dismiss.
       */
      const reminder = page.getByRole('button', { name: '知道了' });
      if ((await reminder.count()) > 0) {
        await reminder.first().click();
        await page.waitForTimeout(200);
      }
      landing = await page.evaluate(() => {
        const editor = document.querySelector('.cm-editor');
        const box = editor?.getBoundingClientRect() ?? null;
        if (box === null) {
          return null;
        }
        const header = document.querySelector('h1')?.closest('header');
        const bar = document.querySelector('nav[aria-label="主要去处"]');
        const top = Math.max(header?.getBoundingClientRect().bottom ?? 0, box.top);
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
      throw new Error(`320×${height}：滚遍了也找不到能落光标的地方（页头把窗口盖住了）`);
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
      const header = document.querySelector('h1').closest('header');
      const bar = document.querySelector('nav[aria-label="主要去处"]');
      const headerBox = header.getBoundingClientRect();
      const barTop = bar?.getBoundingClientRect().top ?? window.innerHeight;
      /*
       * How much window is left for the writing once the regions that claim it
       * have taken theirs. This is the number the defect was about: before the
       * rule it was zero, and the editor could not be brought into it.
       */
      const usable = Math.min(barTop, window.innerHeight) - Math.max(0, Math.min(headerBox.bottom, window.innerHeight));
      return { header: Math.round(headerBox.height), usable: Math.round(usable) };
    });

    /*
     * And with the writing pushed to the top: the header scrolls away with the
     * page (it is `static` on a window this short), so this is the band a user
     * writing a paragraph actually has.
     */
    await page.mouse.move(160, Math.round(height / 2));
    await page.mouse.wheel(0, 320);
    await page.waitForTimeout(300);
    const settled = await page.evaluate(() => {
      const header = document.querySelector('h1').closest('header').getBoundingClientRect();
      const bar = document.querySelector('nav[aria-label="主要去处"]');
      const barTop = bar?.getBoundingClientRect().top ?? window.innerHeight;
      return Math.round(
        Math.min(barTop, window.innerHeight) -
          Math.max(0, Math.min(header.bottom, window.innerHeight)),
      );
    });
    console.log(
      `320×${height}：页头 ${measured.header}px，光标进得去、字打得出来（那一刻可写 ${measured.usable}px，页头滚走后 ${settled}px）`,
    );
  }
} finally {
  await browser.close();
}
