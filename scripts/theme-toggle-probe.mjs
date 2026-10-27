#!/usr/bin/env node
/**
 * Checks the Da Vinci shell and its one-click appearance control in a browser.
 *
 * What a unit test cannot see is the material itself: whether the rail has a
 * divider, whether the content is a raised rounded card, whether its scrollbar
 * belongs to the card's content viewport, whether the composer stays pinned
 * above that viewport, and whether a chosen appearance survives a reload. This
 * probe measures those in real Chromium and leaves light, dark and mobile
 * screenshots for visual review.
 *
 * Run with a realistic workspace:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/theme-toggle-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const screens = '.tmp/redesign/da-vinci/screens';
mkdirSync(screens, { recursive: true });

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });
try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();

  const desktop = await page.evaluate(() => {
    const rail = document.querySelector('aside[aria-label="工作区"]');
    const main = document.querySelector('main');
    const canvas = main?.parentElement;
    const scrollport = main?.querySelector('[data-main-scroll]');
    const railStyle = rail === null ? null : getComputedStyle(rail);
    const mainStyle = main === null ? null : getComputedStyle(main);
    const canvasStyle = canvas === null ? null : getComputedStyle(canvas);
    const scrollportStyle =
      scrollport === null || scrollport === undefined ? null : getComputedStyle(scrollport);
    const scrollbarStyle =
      scrollport === null || scrollport === undefined
        ? null
        : getComputedStyle(scrollport, '::-webkit-scrollbar');
    const scrollbarTrack =
      scrollport === null || scrollport === undefined
        ? null
        : getComputedStyle(scrollport, '::-webkit-scrollbar-track');
    const scrollbarThumb =
      scrollport === null || scrollport === undefined
        ? null
        : getComputedStyle(scrollport, '::-webkit-scrollbar-thumb');
    return {
      title: document.title,
      host: document.documentElement.dataset.host,
      platform: document.documentElement.dataset.platform ?? null,
      uiTheme: document.documentElement.dataset.uiTheme,
      hasBrand: rail?.textContent?.includes('orgdown') ?? false,
      railBorderRight: railStyle?.borderRightWidth,
      railBackground: railStyle?.backgroundColor,
      canvasClass: canvas?.className,
      canvasPadding: canvasStyle?.padding,
      canvasBefore: canvas === null ? null : getComputedStyle(canvas, '::before').content,
      fakeTraffic: document.querySelectorAll('.traffic, .window-row').length,
      dragRowDisplay:
        document.querySelector('.window-drag-row') === null
          ? null
          : getComputedStyle(document.querySelector('.window-drag-row')).display,
      topbarHeight:
        document.querySelector('[data-da-vinci-topbar]')?.getBoundingClientRect().height ?? null,
      pageScrollports: document.querySelectorAll('[data-main-scroll]').length,
      mainRadius: mainStyle?.borderRadius,
      mainBackground: mainStyle?.backgroundColor,
      mainPosition: mainStyle?.position,
      mainOverflowY: mainStyle?.overflowY,
      mainRect: main?.getBoundingClientRect().toJSON(),
      scrollportOverflowY: scrollportStyle?.overflowY,
      scrollportRect: scrollport?.getBoundingClientRect().toJSON(),
      scrollbarWidth: scrollbarStyle?.width,
      scrollbarTrack: scrollbarTrack?.backgroundColor,
      scrollbarThumb: scrollbarThumb?.backgroundColor,
      scrollbarThumbBorder: scrollbarThumb?.borderWidth,
      scrollbarThumbRadius: scrollbarThumb?.borderRadius,
      documentScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      viewport: [innerWidth, innerHeight],
      cardScroll:
        scrollport === null || scrollport === undefined
          ? null
          : [scrollport.clientWidth, scrollport.clientHeight, scrollport.scrollHeight],
      appearance: rail?.querySelector('button[aria-label*="切换到"]')?.getAttribute('aria-label'),
      dark: document.documentElement.classList.contains('dark'),
    };
  });

  assert.equal(desktop.title, 'orgdown');
  assert.equal(desktop.host, 'web', 'a browser must identify itself as the window host');
  assert.equal(desktop.platform, null, 'a browser must not claim a native desktop platform');
  assert.equal(desktop.uiTheme, 'da-vinci', 'the document does not select the registered theme');
  assert.equal(desktop.hasBrand, true, 'the rail does not name orgdown');
  assert.equal(desktop.railBorderRight, '0px', 'the rail still draws a vertical divider');
  assert.equal(desktop.railBackground, 'rgba(0, 0, 0, 0)', 'the rail paints a second surface');
  assert.match(desktop.canvasClass ?? '', /app-canvas/, 'the shared shell is missing');
  assert.equal(desktop.canvasPadding, '0px', 'the application still simulates a window inset');
  assert.equal(desktop.canvasBefore, 'none', 'the application still draws a second window edge');
  assert.equal(desktop.fakeTraffic, 0, 'the browser draws fake macOS traffic lights');
  assert.equal(desktop.dragRowDisplay, 'none', 'the browser reserves native title-bar space');
  assert.equal(desktop.pageScrollports, 1, 'the page has more than one content scrollport');
  assert.ok(
    desktop.topbarHeight !== null && Math.abs(desktop.topbarHeight - 56) < 0.5,
    'the shared page toolbar is not 56px high',
  );
  assert.equal(desktop.mainRadius, '24px', 'the content is not the prototype content card');
  assert.equal(desktop.mainPosition, 'relative', 'the content lost its raised layer');
  assert.equal(desktop.mainOverflowY, 'hidden', 'the rounded card still owns the scrollbar');
  assert.equal(
    desktop.scrollportOverflowY,
    'auto',
    'the card has no inner content scrollport',
  );
  assert.ok(
    Math.abs((desktop.scrollportRect?.right ?? 0) - (desktop.mainRect?.right ?? 0)) <= 1,
    'the scrollbar is not at the content card edge',
  );
  assert.equal(desktop.scrollbarWidth, '12px', 'the scrollbar is not the shared thin rail');
  assert.equal(desktop.scrollbarTrack, 'rgba(0, 0, 0, 0)', 'the scrollbar paints a track');
  assert.equal(desktop.scrollbarThumb, 'rgba(209, 225, 243, 0.16)', 'the dark scrollbar thumb is not themed');
  assert.equal(desktop.scrollbarThumbBorder, '3px', 'the scrollbar thumb is wider than six pixels');
  assert.equal(desktop.scrollbarThumbRadius, '999px', 'the scrollbar thumb is not a capsule');
  assert.deepEqual(desktop.documentScroll, desktop.viewport, 'the window itself scrolls');
  assert.ok(desktop.cardScroll?.[2] > desktop.cardScroll?.[1], 'the card content does not scroll');
  assert.equal(desktop.appearance, '当前为深色，切换到浅色');
  assert.equal(desktop.dark, true);

  console.log('✓ web host: no fake window chrome; transparent rail and rounded content card');
  console.log(
    `✓ scrollports: window ${desktop.viewport.join('×')}, card ${desktop.cardScroll?.slice(0, 2).join('×')}`,
  );

  const composer = page.locator('[data-composer-overlay]');
  await composer.waitFor();
  const composerBefore = await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    const overlay = document.querySelector('[data-content-card-overlay]');
    const composer = document.querySelector('[data-composer-overlay]');
    if (scrollport === null || overlay === null || composer === null) {
      throw new Error('content scrollport, card overlay or composer is missing');
    }
    return {
      insideScrollport: scrollport.contains(composer),
      insideCardOverlay: overlay.contains(composer),
      y: composer.getBoundingClientRect().y,
    };
  });
  assert.equal(composerBefore.insideScrollport, false, 'the composer still scrolls with content');
  assert.equal(composerBefore.insideCardOverlay, true, 'the composer left the content card');

  await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    if (scrollport !== null) {
      scrollport.scrollTop = 320;
    }
  });
  await page.waitForTimeout(100);
  const composerAfter = await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    const composer = document.querySelector('[data-composer-overlay]');
    return {
      scrollTop: scrollport?.scrollTop,
      y: composer?.getBoundingClientRect().y,
    };
  });
  assert.equal(composerAfter.scrollTop, 320, 'the card content did not scroll');
  assert.ok(
    composerAfter.y !== undefined && Math.abs(composerAfter.y - composerBefore.y) < 0.5,
    'the composer moved with the card content',
  );
  await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    if (scrollport !== null) {
      scrollport.scrollTop = 0;
    }
  });
  console.log(
    `✓ composer: y ${Math.round(composerBefore.y)} → ${Math.round(composerAfter.y ?? NaN)} while content scrolls to ${composerAfter.scrollTop}`,
  );

  await page.screenshot({ path: `${screens}/live-dark.png` });

  /*
   * The shell is only a system if every destination inherits it. Visit the
   * working routes and measure the same three promises: one content scrollport,
   * the shared 56px toolbar, and a 24px content card. The screenshots are kept
   * beside the timeline so a later visual review does not have to recreate them.
   */
  const otherPages = [
    ['tasks', 'live-tasks-dark.png'],
    ['calendar', 'live-calendar-dark.png'],
    ['insights', 'live-insights-dark.png'],
    ['review', 'live-review-dark.png'],
    ['notes', 'live-notes-dark.png'],
    ['clusters', 'live-clusters-dark.png'],
  ];
  for (const [route, screenshot] of otherPages) {
    await page.goto(`${base}/${route}`, { waitUntil: 'networkidle' });
    await page.getByRole('main').waitFor();
    await page.waitForTimeout(250);
    const frame = await page.evaluate(() => {
      const main = document.querySelector('main');
      const toolbar = document.querySelector('[data-da-vinci-topbar]');
      return {
        uiTheme: document.documentElement.dataset.uiTheme,
        dark: document.documentElement.classList.contains('dark'),
        toolbarHeight: toolbar?.getBoundingClientRect().height ?? null,
        mainRadius: main === null ? null : getComputedStyle(main).borderRadius,
        pageScrollports: document.querySelectorAll('[data-main-scroll]').length,
        documentScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        viewport: [innerWidth, innerHeight],
      };
    });
    assert.equal(frame.uiTheme, 'da-vinci', `/${route} left the interface theme`);
    assert.equal(frame.dark, true, `/${route} did not inherit the dark appearance`);
    assert.equal(frame.pageScrollports, 1, `/${route} has more than one content scrollport`);
    assert.ok(
      frame.toolbarHeight !== null && Math.abs(frame.toolbarHeight - 56) < 0.5,
      `/${route} does not use the shared 56px toolbar (measured ${String(frame.toolbarHeight)}px)`,
    );
    assert.equal(frame.mainRadius, '24px', `/${route} is not on the shared content card`);
    assert.deepEqual(frame.documentScroll, frame.viewport, `/${route} scrolls the host window`);
    await page.screenshot({ path: `${screens}/${screenshot}` });
  }
  console.log(`✓ ${otherPages.length + 1} working routes share the toolbar, card and theme contract`);
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();

  const dark = page.getByRole('button', { name: '当前为深色，切换到浅色' });
  assert.equal(await dark.getAttribute('aria-pressed'), 'true');
  await dark.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.uiTheme),
    'da-vinci',
    'changing appearance also replaced the interface theme',
  );
  assert.equal(await page.evaluate(() => localStorage.getItem('orgdown.appearance')), 'light');
  assert.equal(
    await page.evaluate(() => localStorage.getItem('orgdown.interfaceTheme')),
    'da-vinci',
    'the interface theme is not cached for the next paint',
  );
  assert.equal(
    await page
      .locator('[data-main-scroll]')
      .evaluate((element) => getComputedStyle(element, '::-webkit-scrollbar-thumb').backgroundColor),
    'rgba(46, 68, 93, 0.2)',
    'the light scrollbar thumb kept the dark appearance',
  );
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${screens}/live-light.png` });

  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();
  assert.equal(
    await page.getByRole('button', { name: '当前为浅色，切换到深色' }).count(),
    1,
    'the light appearance did not survive a reload',
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.uiTheme),
    'da-vinci',
    'the interface theme did not survive a reload',
  );
  assert.equal(await page.evaluate(() => localStorage.getItem('orgdown.appearance')), 'light');
  console.log('✓ appearance: light, dark, cache and reload agree');

  await page.getByRole('button', { name: /^对话/ }).click();
  const chat = page.getByRole('complementary', { name: '对话' });
  await chat.waitFor();
  const chatCard = await chat.evaluate((element) => {
    const style = getComputedStyle(element);
    return { position: style.position, radius: style.borderRadius };
  });
  assert.equal(chatCard.position, 'static');
  assert.equal(chatCard.radius, '24px');
  await page.getByRole('button', { name: '收起对话' }).click();
  console.log('✓ chat: a sibling rounded card, not a second opaque column');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${screens}/live-mobile-light.png` });

  const mobile = await page.evaluate(() => {
    const bar = document.querySelector('nav[aria-label="主要去处"]');
    const main = document.querySelector('main');
    const barStyle = bar === null ? null : getComputedStyle(bar);
    return {
      barPosition: barStyle?.position,
      barZ: barStyle?.zIndex,
      mainRect: main?.getBoundingClientRect().toJSON(),
      documentScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      viewport: [innerWidth, innerHeight],
    };
  });
  assert.equal(mobile.barPosition, 'fixed');
  assert.equal(mobile.barZ, '30', 'the shell layer still overrides the compact bar');
  assert.deepEqual(mobile.documentScroll, mobile.viewport);
  assert.ok((mobile.mainRect?.x ?? 0) > 0, 'the mobile content card touches the shell edge');

  await page.getByRole('button', { name: '更多', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: '工作区' });
  await drawer.waitFor();
  const drawerMaterial = await drawer.locator('aside').evaluate((element) => ({
    material: element.classList.contains('app-material'),
    backdrop: getComputedStyle(element).backdropFilter,
  }));
  assert.equal(drawerMaterial.material, true);
  assert.notEqual(drawerMaterial.backdrop, 'none');

  await drawer.getByRole('button', { name: '当前为浅色，切换到深色' }).click();
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${screens}/live-mobile-dark.png` });
  console.log('✓ mobile: shared frosted drawer, fixed bar and dark appearance');
  console.log(`screenshots: ${screens}`);
} finally {
  await browser.close();
}
