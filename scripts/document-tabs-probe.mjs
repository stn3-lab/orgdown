#!/usr/bin/env node
/**
 * Checks open-document tabs in the window chrome (`ADR-0319`).
 *
 * Destinations belong to the rail. Only open notes become tabs, and those tabs
 * share the single 46px chrome row with the rail fold, history and window
 * tools. The application mark lives at the rail's top. The work card begins
 * directly below that row. This
 * probe verifies the relation in real Chromium, then checks the compact-width
 * overflow contract.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/document-tabs-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const screens = '.tmp/redesign/mist/screens';
mkdirSync(screens, { recursive: true });

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });

/** Waits until a note page has painted its document title. */
const waitForNote = async () => {
  await page.locator('[data-document-title]').waitFor({ timeout: 15_000 });
};

/**
 * Opens notes through the document list so the window stays alive.
 *
 * @param wanted - How many open note tabs the strip should contain.
 */
const openNotes = async (wanted) => {
  await page.goto(`${base}/notes`, { waitUntil: 'networkidle' });
  await waitForWorkspace(page);
  const rows = page.locator('[data-note-surface="list"]');
  await rows.first().waitFor({ timeout: 15_000 });
  const available = await rows.count();

  for (let index = 0; index < Math.min(available, wanted + 4); index += 1) {
    const openCount = await page.locator('[data-document-tab]').count();
    if (openCount >= wanted) {
      return;
    }
    if (new URL(page.url()).pathname !== '/notes') {
      await page.goto(`${base}/notes`, { waitUntil: 'networkidle' });
      await waitForWorkspace(page);
      await rows.first().waitFor({ timeout: 15_000 });
      await page.waitForURL('**/notes');
    }

    const href = await rows.nth(index).getAttribute('href');
    assert.ok(href !== null, `the note at row ${String(index)} has no address`);
    const path = new URL(href, base).pathname;
    await rows.nth(index).click();
    await page.waitForURL((url) => url.pathname === path);
    await waitForNote();
    await page.waitForFunction(
      (target) => document.querySelectorAll('[data-document-tab]').length >= target,
      Math.min(index + 1, wanted),
      { timeout: 15_000 },
    );
  }
  throw new Error(`the demo workspace could not open ${wanted} notes`);
};

/** Reads the tabs' placement in the chrome, rows and overflow state. */
const readStrip = () =>
  page.evaluate(() => {
    const strip = document.querySelector('[data-document-tabs]');
    const chrome = document.querySelector('[data-app-chrome]');
    const main = document.querySelector('main');
    const scrollport = document.querySelector('[data-main-scroll]');
    if (strip === null || chrome === null || main === null) {
      return null;
    }

    const documentRows = [...strip.querySelectorAll('[data-document-tab]')];
    const active = strip.querySelector('[data-document-tab] [aria-current="page"]');
    const activeRow = active?.closest('li') ?? null;
    const activeFill = (() => {
      let surface = active;
      while (surface !== null && surface !== strip) {
        const fill = getComputedStyle(surface).backgroundColor;
        if (fill !== 'rgba(0, 0, 0, 0)') {
          return fill;
        }
        surface = surface.parentElement;
      }
      return 'rgba(0, 0, 0, 0)';
    })();
    const stripRect = strip.getBoundingClientRect();
    const chromeRect = chrome.getBoundingClientRect();
    const mainRect = main.getBoundingClientRect();
    const activeRect = active?.getBoundingClientRect() ?? null;
    const controls = [...strip.querySelectorAll('button')];
    const scroller = strip.querySelector('[data-document-tab-scroll]');

    return {
      inChrome: chrome.contains(strip),
      inMain: main.contains(strip),
      inScrollport: scrollport?.contains(strip) ?? false,
      insideChrome:
        stripRect.left >= chromeRect.left - 0.5 &&
        stripRect.right <= chromeRect.right + 0.5 &&
        stripRect.top >= chromeRect.top - 0.5 &&
        stripRect.bottom <= chromeRect.bottom + 0.5,
      belowChrome: Math.abs(mainRect.top - chromeRect.bottom) <= 0.5,
      stripTop: stripRect.top,
      stripBottom: stripRect.bottom,
      chromeTop: chromeRect.top,
      chromeBottom: chromeRect.bottom,
      mainTop: mainRect.top,
      stripLeft: stripRect.left,
      stripRight: stripRect.right,
      mainLeft: mainRect.left,
      scrollerLeft: scroller?.getBoundingClientRect().left ?? null,
      scrollerRight: scroller?.getBoundingClientRect().right ?? null,
      activeLeft: activeRect?.left ?? null,
      activeRight: activeRect?.right ?? null,
      rowHeight: documentRows[0]?.getBoundingClientRect().height ?? null,
      documentLabels: documentRows.map((row) =>
        (row.textContent ?? '').replace(/\s+/gu, ' ').trim(),
      ),
      activeLabel: (active?.textContent ?? '').replace(/\s+/gu, ' ').trim(),
      homeTabs: strip.querySelectorAll('[data-home-tab]').length,
      activeRowFill: activeRow === null ? null : getComputedStyle(activeRow).backgroundColor,
      activeFill,
      smallestControl: controls.reduce(
        (smallest, control) => Math.min(smallest, control.getBoundingClientRect().height),
        Number.POSITIVE_INFINITY,
      ),
      overflowX: scroller === null ? null : getComputedStyle(scroller).overflowX,
      scrollsInside:
        scroller !== null && scroller.scrollWidth > scroller.clientWidth + 1,
      activeVisible:
        activeRect === null
          ? null
          /*
           * A phone can leave less room than one tab needs after the history,
           * application mark and window tools take their share. The row can still keep the
           * tab's leading edge in view; demanding the whole tab would make the
           * assertion contradict the width available to it.
           */
          : activeRect.left >= (scroller?.getBoundingClientRect().left ?? stripRect.left) - 1 &&
            activeRect.left < (scroller?.getBoundingClientRect().right ?? stripRect.right) - 1,
      documentScrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    };
  });

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await waitForWorkspace(page);
  const noTabs = await page.evaluate(() => ({
    documentTabs: document.querySelectorAll('[data-document-tab]').length,
    chrome: document.querySelector('[data-app-chrome]') !== null,
    mainTop: document.querySelector('main')?.getBoundingClientRect().top ?? null,
    chromeBottom:
      document.querySelector('[data-app-chrome]')?.getBoundingClientRect().bottom ?? null,
  }));
  assert.equal(noTabs.documentTabs, 0, 'a system page became an open-document tab');
  assert.equal(noTabs.chrome, true, 'the window chrome is missing');
  assert.ok(
    noTabs.mainTop !== null &&
      noTabs.chromeBottom !== null &&
      Math.abs(noTabs.mainTop - noTabs.chromeBottom) <= 0.5,
    'the work card does not begin directly below the chrome',
  );

  await openNotes(2);
  await page.waitForTimeout(300);
  const desktop = await readStrip();
  assert.ok(desktop !== null, 'opening two notes did not create document tabs');
  assert.equal(desktop.documentLabels.length, 2, 'the strip does not hold both open notes');
  assert.equal(desktop.homeTabs, 0, 'a fixed Home tab is still in the document strip');
  assert.equal(desktop.inChrome, true, 'open-document tabs left the window chrome');
  assert.equal(desktop.insideChrome, true, 'open-document tabs overflow the 46px chrome row');
  assert.equal(desktop.belowChrome, true, 'the work card did not start below the chrome');
  assert.equal(desktop.inMain, false, 'open notes pull the strip back into the card');
  assert.ok(
    desktop.scrollerLeft !== null &&
      Math.abs(desktop.scrollerLeft - desktop.mainLeft) <= 0.5,
    `the document tab lane is not aligned with the work card: ${String(desktop.scrollerLeft)} vs ${String(desktop.mainLeft)}`,
  );
  assert.ok(
    desktop.rowHeight !== null && Math.abs(desktop.rowHeight - 32) < 0.5,
    `a document-tab row is not 32px high (measured ${String(desktop.rowHeight)}px)`,
  );
  assert.notEqual(
    desktop.activeFill,
    'rgba(0, 0, 0, 0)',
    'the selected document tab has no shared pill surface',
  );
  assert.ok(
    desktop.smallestControl >= 24,
    `a document-tab control is smaller than 24px (${String(desktop.smallestControl)}px)`,
  );

  await page.locator('[data-main-scroll]').evaluate((element) => {
    element.scrollTop = 500;
  });
  await page.waitForTimeout(200);
  const scrolled = await readStrip();
  assert.ok(scrolled !== null);
  assert.ok(
    Math.abs(scrolled.stripTop - desktop.stripTop) < 0.5,
    'the document tabs moved when the document scrolled',
  );
  assert.deepEqual(scrolled.documentLabels, desktop.documentLabels);
  await page.screenshot({ path: `${screens}/tabs-desktop.png` });
  console.log('✓ desktop: open notes share the chrome row and the card starts below it');

  const leaving = desktop.activeLabel;
  const leavingLink = page
    .locator('[data-document-tab]')
    .filter({ hasText: leaving })
    .locator('a[aria-current="page"]');
  const nextHref = await page
    .locator('[data-document-tab] a')
    .filter({ hasNotText: leaving })
    .first()
    .getAttribute('href');
  assert.ok(nextHref !== null, 'the remaining note has no address');
  await leavingLink.click({ button: 'middle' });
  const nextPath = new URL(nextHref, base).pathname;
  await page.waitForURL((url) => url.pathname === nextPath);
  await waitForNote();

  const closed = await readStrip();
  assert.ok(closed !== null, 'closing one note removed the remaining document tab');
  assert.equal(closed.documentLabels.length, 1, 'closing a note left the wrong open set');
  assert.equal(closed.homeTabs, 0, 'a fixed Home tab returned after closing a note');
  console.log('✓ closing a note lands on its neighbour while the remaining tab stays');

  await page
    .locator('aside[aria-label="工作区"]')
    .getByRole('link', { name: '随记' })
    .click();
  await page.waitForURL('**/timeline');
  await page.getByRole('main').waitFor();
  const elsewhere = await readStrip();
  assert.ok(elsewhere !== null, 'leaving the note route removed the open-document inventory');
  assert.equal(elsewhere.activeLabel, '', 'a note tab stayed selected on the journal');
  assert.equal(elsewhere.homeTabs, 0, 'a fixed Home tab is still in the document strip');
  assert.equal(
    elsewhere.documentLabels.length,
    1,
    'leaving the note removed the open-note inventory',
  );
  console.log('✓ elsewhere: open-note tabs remain and none is marked current');

  await page.setViewportSize({ width: 390, height: 844 });
  await openNotes(4);
  await page.waitForTimeout(300);
  const mobile = await readStrip();
  assert.ok(mobile !== null, 'the phone lost its open-document tabs');
  assert.equal(mobile.homeTabs, 0, 'the phone still renders a fixed Home tab');
  assert.equal(mobile.inChrome, true, 'the phone moved the tabs out of the chrome');
  assert.equal(mobile.insideChrome, true, 'the phone tabs overflow the chrome');
  assert.equal(mobile.inMain, false, 'the phone moved the strip into the card');
  assert.ok(mobile.documentLabels.length >= 4, 'the phone lost open document tabs');
  assert.equal(mobile.scrollsInside, true, 'the phone tab row has nothing to scroll');
  assert.equal(mobile.overflowX, 'auto', 'the phone tab row does not scroll sideways');
  assert.equal(
    mobile.documentScrollWidth,
    mobile.viewportWidth,
    'the document-tab row gives the window a horizontal scrollbar',
  );
  assert.equal(mobile.activeVisible, true, 'the active tab is scrolled out of view');
  await page.screenshot({ path: `${screens}/tabs-mobile.png` });
  console.log(
    `✓ mobile: ${mobile.documentLabels.length} open notes scroll inside the chrome`,
  );
  console.log(`screenshots: ${screens}/tabs-*.png`);
} finally {
  await browser.close();
}
