#!/usr/bin/env node
/**
 * Checks where the open documents live, and what they look like there
 * (`ADR-0270`).
 *
 * A document is a property of the window rather than of a page, so its strip
 * stands on the work card's top edge — inside the card, above the column that
 * scrolls. That claim is only true if the strip stays put while the content
 * moves, and it is only usable if it is a ledger — 32px rows, a 12px name, a
 * 2px rule under the open one — whose open tab paints the card's own colour so
 * the paper continues into it. jsdom computes no layout, so all of it is
 * measured here in Chromium: the strip is in the card and outside the
 * scrollport, its box does not move when the column scrolls, closing the open
 * tab lands on its neighbour, no tab is marked away from a note's own page
 * (`ADR-0292`), and at 390×844 the strip scrolls inside itself without the
 * window gaining a horizontal scrollbar.
 *
 * Run with the realistic workspace:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/document-tabs-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const screens = '.tmp/redesign/mist/screens';
mkdirSync(screens, { recursive: true });

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });

/**
 * Opens the first `count` notes of the workspace, one address at a time.
 *
 * An address is how a reader arrives from a link, a bookmark or another
 * program, and `NotePage` is the one place that says a shown note is an open
 * note — so walking in through the addresses tests the same path the strip
 * exists for.
 *
 * @param count - How many notes to open.
 * @returns The addresses that were opened.
 */
const openNotes = async (count) => {
  await page.goto(`${base}/notes`, { waitUntil: 'networkidle' });
  await page.locator('[data-note-surface="list"]').first().waitFor();
  const hrefs = await page
    .locator('[data-note-surface="list"]')
    .evaluateAll(
      (rows, wanted) =>
        rows
          .slice(0, wanted)
          .map((row) => row.getAttribute('href') ?? '')
          .filter((href) => href !== ''),
      count,
    );
  assert.ok(hrefs.length >= count, `the demo workspace has fewer than ${count} notes to open`);

  for (const href of hrefs) {
    await page.goto(`${base}${href}`, { waitUntil: 'networkidle' });
    await page.getByRole('navigation', { name: '打开的文稿' }).waitFor();
  }
  return hrefs;
};

/**
 * Opens notes from the list, without leaving the application.
 *
 * Walking in by address is the path a link takes, but it also restarts the
 * window — and a tab is written to the workspace asynchronously, so opening
 * four notes that way in a tight loop can reload before the previous write
 * lands. Measuring the strip's own overflow needs the tabs, not the arrival
 * path, so this walks in through the list instead. A row that is already open
 * adds no tab, which is why the loop stops on the count rather than on the
 * number of clicks.
 *
 * @param wanted - How many tabs the strip should hold when this returns.
 */
const openNotesInApp = async (wanted) => {
  await page.goto(`${base}/notes`, { waitUntil: 'networkidle' });
  const rows = page.locator('[data-note-surface="list"]');
  await rows.first().waitFor();
  const total = Math.min(await rows.count(), wanted + 2);
  for (let index = 0; index < total; index += 1) {
    await rows.nth(index).click();
    await page.getByRole('navigation', { name: '打开的文稿' }).waitFor();
    if ((await page.locator('[data-document-tabs] a').count()) >= wanted) {
      return;
    }
    await page.goBack();
    await rows.first().waitFor();
  }
};

/** Everything the strip promises, read in one pass. */
const readStrip = () =>
  page.evaluate(() => {
    const strip = document.querySelector('[data-document-tabs]');
    const main = document.querySelector('main');
    const scrollport = document.querySelector('[data-main-scroll]');
    if (strip === null) {
      return null;
    }
    const rows = [...strip.querySelectorAll('li')];
    const active = strip.querySelector('a[aria-current="page"]');
    const activeRow = active?.closest('li') ?? null;
    const activeStyle = active === null ? null : getComputedStyle(active);
    const rowStyle = activeRow === null ? null : getComputedStyle(activeRow);
    const cardStyle = main === null ? null : getComputedStyle(main);
    const stripRect = strip.getBoundingClientRect();
    const activeRect = active?.getBoundingClientRect() ?? null;
    const controls = [...strip.querySelectorAll('button')];
    return {
      inMain: main?.contains(strip) ?? false,
      inScrollport: scrollport?.contains(strip) ?? false,
      /* The strip's bottom is the scrollport's top: one edge, not two rows. */
      sitsOnScrollport:
        scrollport === null ? null : Math.abs(stripRect.bottom - scrollport.getBoundingClientRect().top) < 1.5,
      activeRowFill: rowStyle?.backgroundColor ?? null,
      cardFill: cardStyle?.backgroundColor ?? null,
      top: stripRect.top,
      left: stripRect.left,
      right: stripRect.right,
      rowHeight: rows[0]?.getBoundingClientRect().height ?? null,
      rows: rows.length,
      labels: [...strip.querySelectorAll('a')].map((link) => (link.textContent ?? '').trim()),
      activeLabel: (active?.textContent ?? '').trim(),
      underlineWidth: rowStyle?.borderBottomWidth ?? null,
      underlineColor: rowStyle?.borderBottomColor ?? null,
      activeFill: activeStyle?.backgroundColor ?? null,
      activeFontSize: activeStyle?.fontSize ?? null,
      smallestControl: controls.reduce(
        (smallest, control) => Math.min(smallest, control.getBoundingClientRect().height),
        Number.POSITIVE_INFINITY,
      ),
      overflowX: getComputedStyle(strip).overflowX,
      scrollsInside: strip.scrollWidth > strip.clientWidth,
      activeVisible:
        activeRect === null
          ? null
          : activeRect.left >= stripRect.left - 1 && activeRect.right <= stripRect.right + 1,
      documentScrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    };
  });

try {
  await openNotes(2);
  const desktop = await readStrip();
  assert.ok(desktop !== null, 'opening two notes drew no tab strip');

  /*
   * `ADR-0270`: the strip belongs to the window, and it stands on the card's
   * own top edge. Inside the scrollport it would leave the screen the moment
   * the reader scrolled; on the plane above the card it would read as a second
   * toolbar rather than as the top of the paper.
   */
  assert.equal(desktop.inMain, true, 'the tab strip is not on the work card');
  assert.equal(desktop.inScrollport, false, 'the tab strip is inside the scrolling content');
  assert.equal(desktop.sitsOnScrollport, true, 'the tab strip does not end where the page begins');
  assert.equal(desktop.rows, 2, 'the strip does not hold the documents that were opened');
  /*
   * The merge: the open tab is painted in the card's own colour, which is what
   * lets it cover the hairline under the strip and continue the page upward.
   */
  assert.equal(
    desktop.activeRowFill,
    desktop.cardFill,
    'the open tab does not wear the card’s own colour',
  );

  // The ledger, not a pill: 32px rows, a 12px name, a 2px rule under the open one.
  assert.ok(
    desktop.rowHeight !== null && Math.abs(desktop.rowHeight - 32) < 0.5,
    `a tab row is not 32px high (measured ${String(desktop.rowHeight)}px)`,
  );
  assert.equal(desktop.activeFontSize, '12px', 'a tab name is not the 12px ledger label');
  assert.equal(desktop.underlineWidth, '2px', 'the open tab is not marked by a 2px rule');
  assert.notEqual(
    desktop.underlineColor,
    'rgba(0, 0, 0, 0)',
    'the open tab’s rule is drawn in nothing',
  );
  assert.equal(desktop.activeFill, 'rgba(0, 0, 0, 0)', 'a tab still paints a pill behind its name');
  assert.ok(
    desktop.smallestControl >= 24,
    `a tab control is smaller than 24px (${String(desktop.smallestControl)}px)`,
  );

  /*
   * The point of moving the strip: it is the same row whatever the content
   * does. Scrolling the column must not move it by a pixel.
   */
  await page.locator('[data-main-scroll]').evaluate((element) => {
    element.scrollTop = 500;
  });
  await page.waitForTimeout(200);
  const scrolled = await readStrip();
  assert.ok(scrolled !== null);
  assert.ok(
    Math.abs(scrolled.top - desktop.top) < 0.5,
    'the tab strip moved when the content scrolled',
  );
  assert.deepEqual(scrolled.labels, desktop.labels, 'scrolling changed which documents are open');
  await page.screenshot({ path: `${screens}/tabs-desktop.png` });

  /*
   * Closing the open tab is the one gesture whose answer is not local: the
   * reader has to land somewhere, and the tab that came forward is where.
   */
  const [first, second] = desktop.labels;
  assert.ok(first !== undefined && second !== undefined, 'the two tabs are not named');
  const leaving = desktop.activeLabel;
  await page.getByRole('button', { name: `关闭标签：${leaving}` }).click();
  await page.getByRole('navigation', { name: '打开的文稿' }).waitFor();
  await page.waitForFunction(
    (label) =>
      [...document.querySelectorAll('[data-document-tabs] a')].every(
        (link) => (link.textContent ?? '').trim() !== label,
      ),
    leaving,
  );

  const closed = await readStrip();
  assert.ok(closed !== null);
  assert.equal(closed.rows, 1, 'closing a tab did not leave exactly the other one');
  assert.equal(closed.activeLabel, leaving === first ? second : first, 'the tab in front is not the one that came forward');
  assert.equal(await page.evaluate(() => location.pathname.startsWith('/notes/')), true, 'closing a tab left the note reading');
  console.log('✓ desktop: two tabs on the card edge, 32px rows, 12px names, a 2px rule');
  console.log('✓ closing the open tab lands on its neighbour, and the strip does not scroll away');

  /*
   * A tab is marked by the address, not by memory (`ADR-0292`). Standing on the
   * timeline, every tab is unmarked: the strip says what is open, and the rail
   * and the page's head say where the reader is.
   */
  // Walked in through the rail rather than by address: a reload would ask the
  // workspace to restore the strip, and this measurement is about the strip
  // that is already open.
  await page.getByRole('link', { name: '随记' }).first().click();
  await page.waitForURL('**/timeline');
  await page.getByRole('navigation', { name: '打开的文稿' }).waitFor();
  const elsewhere = await readStrip();
  assert.ok(elsewhere !== null, 'leaving the note closed the strip');
  assert.equal(
    elsewhere.activeLabel,
    '',
    'a tab is still marked while the window shows the timeline',
  );
  assert.equal(elsewhere.rows, 1, 'leaving the note changed which documents are open');
  console.log('✓ elsewhere: no tab is marked off a document’s own page');

  /*
   * At a phone width the card is narrow, so the strip has to scroll inside
   * itself and bring the open tab into view. What it must not do is give the
   * window a horizontal scrollbar.
   */
  await page.setViewportSize({ width: 390, height: 844 });
  await openNotesInApp(4);
  const mobile = await readStrip();
  assert.ok(mobile !== null, 'the phone lost the tab strip');
  assert.equal(mobile.inMain, true, 'the phone moved the tabs off the card');
  assert.ok(mobile.rows >= 4, `the phone lost tabs (${mobile.rows} are open)`);
  assert.equal(mobile.scrollsInside, true, 'the phone strip has nothing to scroll');
  assert.equal(mobile.overflowX, 'auto', 'the phone strip does not scroll sideways');
  assert.equal(
    mobile.documentScrollWidth,
    mobile.viewportWidth,
    'the tab strip gives the window a horizontal scrollbar',
  );
  assert.equal(mobile.activeVisible, true, 'the open tab is scrolled out of the strip');
  assert.ok(
    mobile.right <= mobile.viewportWidth,
    'the tab strip runs past the right edge of the window',
  );
  await page.screenshot({ path: `${screens}/tabs-mobile.png` });
  console.log(
    `✓ mobile: ${mobile.rows} tabs scroll inside ${Math.round(mobile.right - mobile.left)}px, the open one in view`,
  );
  console.log(`screenshots: ${screens}/tabs-*.png`);
} finally {
  await browser.close();
}
