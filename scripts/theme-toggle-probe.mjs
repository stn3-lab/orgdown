#!/usr/bin/env node
/**
 * Checks the Mist shell and its one-click appearance control in a browser.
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

const screens = '.tmp/redesign/mist/screens';
mkdirSync(screens, { recursive: true });

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });
try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();
  /*
   * The journal opens at its live end (`ADR-0269`), which is a scroll: wait for
   * the scroll indicator to fade before measuring an idle thumb.
   */
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === null,
  );

  const desktop = await page.evaluate(() => {
    const rail = document.querySelector('aside[aria-label="工作区"]');
    const main = document.querySelector('main');
    const canvas = main?.closest('.app-canvas');
    const chrome = document.querySelector('[data-app-chrome]');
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
      hasBrand: (rail?.textContent ?? '').toLowerCase().includes('orgdown'),
      railLogo: rail === null ? null : rail.querySelector('img[src="/logo.svg"]') !== null,
      railBorderRight: railStyle?.borderRightWidth,
      railBackground: railStyle?.backgroundColor,
      /*
       * The rail and the card begin at the same height (`ADR-0273`): two columns
       * of one window, not a rail hanging from the title bar.
       */
      railFirstTop: rail?.firstElementChild?.getBoundingClientRect().top ?? null,
      canvasClass: canvas?.className,
      canvasPadding: canvasStyle?.padding,
      canvasBefore: canvas === null ? null : getComputedStyle(canvas, '::before').content,
      canvasBackground: canvasStyle?.backgroundColor,
      canvasImage: canvasStyle?.backgroundImage,
      chromeHeight: chrome?.getBoundingClientRect().height ?? null,
      chromeDrag: chrome?.hasAttribute('data-window-drag') ?? false,
      fakeTraffic: document.querySelectorAll('.traffic, .window-row').length,
      dragRowDisplay:
        document.querySelector('.window-drag-row') === null
          ? null
          : getComputedStyle(document.querySelector('.window-drag-row')).display,
      topbarHeight:
        document.querySelector('[data-app-topbar]')?.getBoundingClientRect().height ?? null,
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
      appearance: chrome
        ?.querySelector('button[aria-label*="切换到"]')
        ?.getAttribute('aria-label'),
      dark: document.documentElement.classList.contains('dark'),
    };
  });

  assert.equal(desktop.title, 'orgdown');
  assert.equal(desktop.host, 'web', 'a browser must identify itself as the window host');
  assert.equal(desktop.platform, null, 'a browser must not claim a native desktop platform');
  assert.equal(desktop.uiTheme, 'mist', 'the document does not select the registered theme');
  /*
   * `ADR-0270`: the host already says which application this is. A name, a mark
   * and a subtitle above the first destination were three lines of chrome that
   * were not a place.
   */
  assert.equal(desktop.hasBrand, false, 'the rail still carries a brand block');
  assert.equal(desktop.railLogo, false, 'the rail still draws the logo');
  assert.equal(desktop.railBorderRight, '0px', 'the rail still draws a vertical divider');
  assert.equal(desktop.railBackground, 'rgba(0, 0, 0, 0)', 'the rail paints a second surface');
  assert.ok(
    desktop.railFirstTop !== null &&
      Math.abs(desktop.railFirstTop - desktop.mainRect.top) <= 2,
    `the rail starts ${String(desktop.railFirstTop)} and the card ${String(desktop.mainRect.top)}`,
  );
  /*
   * `ADR-0275`: the rail's report borrows Apple Journal's Insights *content* —
   * a figure large, a cadence and a total beside it — and nothing of its
   * drawing. The card keeps Mist's own surface, ink and radius, and draws no
   * chart.
   */
  const insight = await page.evaluate(() => {
    const card = document.querySelector('[data-insight-card]');
    const rail = card?.closest('aside') ?? null;
    if (card === null || rail === null) {
      return null;
    }
    /* What the tokens say the card and its ink should be, resolved by the browser. */
    const swatch = document.createElement('span');
    swatch.style.background = 'var(--app-bg-rail-card)';
    swatch.style.color = 'var(--app-text-primary)';
    document.body.append(swatch);
    const expectedFill = getComputedStyle(swatch).backgroundColor;
    const expectedInk = getComputedStyle(swatch).color;
    swatch.remove();

    const style = getComputedStyle(card);
    const cardBox = card.getBoundingClientRect();
    const railBox = rail.getBoundingClientRect();
    const figures = ['entries', 'days', 'characters'].map(
      (name) => card.querySelector(`[data-insight-value="${name}"]`),
    );
    const sizeOf = (node) =>
      node === null ? 0 : Math.round(Number.parseFloat(getComputedStyle(node).fontSize));
    const label = [...card.querySelectorAll('span')].find(
      (node) => node.textContent?.trim() === '累计字数',
    );
    return {
      fill: style.backgroundColor,
      ink: style.color,
      gradient: style.backgroundImage,
      radius: Math.round(Number.parseFloat(style.borderTopLeftRadius)),
      expectedFill,
      expectedInk,
      figures: figures.map((node) => node?.textContent ?? ''),
      big: sizeOf(figures[0] ?? null),
      small: sizeOf(figures[1] ?? null),
      labelInk: label === undefined ? '' : getComputedStyle(label).color,
      chart: card.querySelector('[data-activity-heatmap]') !== null,
      gradientCount: [...rail.querySelectorAll('*')].filter((node) =>
        getComputedStyle(node).backgroundImage.includes('linear-gradient'),
      ).length,
      overflows: cardBox.right > railBox.right + 0.5,
    };
  });
  assert.ok(insight !== null, 'the rail has no insight card');
  assert.equal(insight.gradient, 'none', 'the rail card is filled or gradient, not Mist’s quiet panel');
  assert.equal(insight.fill, insight.expectedFill, 'the rail card does not wear the rail card surface');
  assert.equal(insight.ink, insight.expectedInk, 'the card’s figures are not drawn in primary ink');
  assert.equal(insight.radius, 12, 'the rail card is not the 12px panel');
  assert.equal(insight.gradientCount, 0, 'the rail draws a gradient');
  assert.equal(insight.chart, false, 'the card still draws a chart');
  assert.equal(insight.overflows, false, 'the card is wider than the rail');
  assert.notEqual(insight.labelInk, insight.ink, 'the card’s quiet labels are as loud as its figures');
  assert.ok(insight.big >= 28, `the year's figure is ${String(insight.big)}px, not the card's largest`);
  assert.ok(insight.small > 0 && insight.small < insight.big, 'the two small figures are not smaller');
  for (const [index, figure] of insight.figures.entries()) {
    assert.match(figure, /^[\d,]+$/u, `figure ${String(index)} is not a count: 「${figure}」`);
  }
  console.log(
    `✓ rail insight card: ${insight.figures[0]} this year · ${insight.figures[1]} days · ` +
      `${insight.figures[2]} characters, ${String(insight.big)}px in primary ink`,
  );

  assert.match(desktop.canvasClass ?? '', /app-canvas/, 'the shared shell is missing');
  assert.equal(desktop.canvasPadding, '0px', 'the application still simulates a window inset');
  assert.equal(desktop.canvasBefore, 'none', 'the application still draws a second window edge');
  /*
   * `ADR-0268`: the window's plane is one flat colour. The gradient belongs to
   * the stage outside the window, which the host draws and the renderer does
   * not.
   */
  assert.equal(desktop.canvasImage, 'none', 'the window plane still paints a gradient');
  assert.equal(desktop.canvasBackground, 'rgb(11, 14, 19)', 'the dark plane is not the token');
  assert.ok(
    desktop.chromeHeight !== null && Math.abs(desktop.chromeHeight - 46) < 0.5,
    'the window chrome is not 46px high',
  );
  assert.equal(desktop.chromeDrag, true, 'the window chrome is not a drag region');
  assert.equal(desktop.fakeTraffic, 0, 'the browser draws fake macOS traffic lights');
  assert.equal(desktop.dragRowDisplay, null, 'the rail still carries a drag row');
  assert.equal(desktop.pageScrollports, 1, 'the page has more than one content scrollport');
  assert.ok(
    desktop.topbarHeight !== null && Math.abs(desktop.topbarHeight - 46) < 0.5,
    'the shared page toolbar is not 46px high',
  );
  assert.equal(desktop.mainRadius, '18px', 'the content is not the prototype content card');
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
  assert.equal(desktop.scrollbarWidth, '8px', 'the scrollbar is not the shared thin rail');
  assert.equal(desktop.scrollbarTrack, 'rgba(0, 0, 0, 0)', 'the scrollbar paints a track');
  // Mist hides the bar until the content moves; a bar that is always on is one
  // more line in a surface that is trying to have none.
  assert.equal(desktop.scrollbarThumb, 'rgba(0, 0, 0, 0)', 'the idle scrollbar thumb is visible');
  assert.equal(desktop.scrollbarThumbBorder, '2px', 'the scrollbar thumb is wider than its rail');
  assert.equal(desktop.scrollbarThumbRadius, '999px', 'the scrollbar thumb is not a capsule');
  assert.deepEqual(desktop.documentScroll, desktop.viewport, 'the window itself scrolls');
  assert.ok(desktop.cardScroll?.[2] > desktop.cardScroll?.[1], 'the card content does not scroll');
  assert.equal(desktop.appearance, '当前为深色，切换到浅色');
  assert.equal(desktop.dark, true);

  console.log('✓ web host: no fake window chrome; transparent rail and rounded content card');
  console.log(
    `✓ scrollports: window ${desktop.viewport.join('×')}, card ${desktop.cardScroll?.slice(0, 2).join('×')}`,
  );

  /*
   * `ADR-0269`: the composer is a row of the stream at the live end. It is
   * inside the scrollport, it sticks to the bottom while reading forward, and
   * once the reader is 120px away from it the same node detaches into a slim
   * bar without moving on screen.
   */
  await page.locator('[data-composer]').waitFor();
  const composerBefore = await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    const slot = document.querySelector('[data-composer-slot]');
    const composer = document.querySelector('[data-composer]');
    if (scrollport === null || slot === null || composer === null) {
      throw new Error('content scrollport, composer slot or composer is missing');
    }
    const slotStyle = getComputedStyle(slot);
    return {
      insideScrollport: scrollport.contains(composer),
      position: slotStyle.position,
      order: slotStyle.order,
      floating: composer.getAttribute('data-composer-floating'),
      variant: composer.getAttribute('data-composer-variant'),
      y: composer.getBoundingClientRect().y,
      bottom: composer.getBoundingClientRect().bottom,
      scrollTop: scrollport.scrollTop,
      distance: scrollport.scrollHeight - scrollport.scrollTop - scrollport.clientHeight,
    };
  });
  assert.equal(composerBefore.insideScrollport, true, 'the composer is not part of the stream');
  assert.equal(composerBefore.variant, 'inline', 'the composer is not an editable record row');
  assert.equal(composerBefore.position, 'sticky', 'the composer does not stick to the live end');
  assert.equal(composerBefore.floating, null, 'the composer detached before anyone scrolled');
  assert.ok(composerBefore.distance < 120, 'the journal did not open at the live end');

  /*
   * A wheel first: only a gesture tells the journal the reader moved, because
   * the page also moves this column itself when it places an entry (`ADR-0291`).
   * Far enough from the live end that the row must detach.
   */
  await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    if (scrollport !== null) {
      scrollport.dispatchEvent(new WheelEvent('wheel', { deltaY: -300 }));
      scrollport.scrollTop = 0;
    }
  });
  await page.waitForFunction(
    () => document.querySelector('[data-composer]')?.getAttribute('data-composer-floating') === 'true',
  );
  const composerAfter = await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    const composer = document.querySelector('[data-composer]');
    const style = composer === null ? null : getComputedStyle(composer);
    return {
      scrollTop: scrollport?.scrollTop,
      y: composer?.getBoundingClientRect().y,
      bottom: composer?.getBoundingClientRect().bottom,
      /*
       * Detached, the prompt is a panel of its own (`ADR-0271`): its own paper,
       * a hairline and the overlay shadow, so it reads as standing on the text
       * rather than as the page fading out.
       */
      radius: style?.borderRadius ?? null,
      background: style?.backgroundColor ?? null,
      borderWidth: style?.borderTopWidth ?? null,
      borderStyle: style?.borderTopStyle ?? null,
      shadow: style?.boxShadow ?? null,
      /* The prompt states focus itself; a ring around it would be permanent frame. */
      outline: style?.outlineStyle ?? null,
      text: (composer?.textContent ?? '').replace(/\s+/gu, ' ').trim(),
      textareaHeight: composer?.querySelector('textarea')?.getBoundingClientRect().height ?? null,
    };
  });
  assert.equal(composerAfter.scrollTop, 0, 'the card content did not scroll');
  /*
   * The detached row is shorter than the inline one, so its top moves; what
   * must not move is the edge it is pinned by.
   */
  assert.ok(
    composerAfter.bottom !== undefined &&
      Math.abs(composerAfter.bottom - composerBefore.bottom) < 1,
    'the composer left the bottom of the card',
  );
  assert.equal(composerAfter.radius, '12px', 'the detached prompt is not the overlay radius');
  assert.equal(
    composerAfter.background,
    'rgb(31, 36, 45)',
    'the detached prompt paints the card colour instead of its own paper',
  );
  assert.equal(composerAfter.borderWidth, '1px', 'the detached prompt has no edge');
  assert.equal(composerAfter.borderStyle, 'solid');
  assert.equal(composerAfter.outline, 'none', 'the prompt draws a focus ring around itself');
  assert.notEqual(composerAfter.shadow, 'none', 'the detached prompt floats without a shadow');
  assert.match(composerAfter.text, /现在/u, 'the detached prompt does not say when it lands');
  assert.doesNotMatch(
    composerAfter.text,
    /新记录|写进今天/u,
    'the detached prompt still explains what the box is',
  );
  assert.ok(
    composerAfter.textareaHeight !== null && composerAfter.textareaHeight >= 44,
    `the prompt is one line tall (${String(composerAfter.textareaHeight)}px)`,
  );
  await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    if (scrollport !== null) {
      scrollport.scrollTop = scrollport.scrollHeight;
    }
  });
  await page.waitForFunction(
    () => document.querySelector('[data-composer]')?.getAttribute('data-composer-floating') === null,
  );
  console.log(
    `✓ composer: inline record row, sticky at the live end, detached at ${Math.round(composerBefore.y)}`,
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
    ['insight', 'live-insight-dark.png'],
    ['notes', 'live-notes-dark.png'],
    ['settings', 'live-settings-dark.png'],
  ];
  for (const [route, screenshot] of otherPages) {
    await page.goto(`${base}/${route}`, { waitUntil: 'networkidle' });
    await page.getByRole('main').waitFor();
    await page.waitForTimeout(250);
    const frame = await page.evaluate(() => {
      const main = document.querySelector('main');
      const toolbar = document.querySelector('[data-app-topbar]');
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
    assert.equal(frame.uiTheme, 'mist', `/${route} left the interface theme`);
    assert.equal(frame.dark, true, `/${route} did not inherit the dark appearance`);
    assert.equal(frame.pageScrollports, 1, `/${route} has more than one content scrollport`);
    assert.ok(
      frame.toolbarHeight !== null && Math.abs(frame.toolbarHeight - 46) < 0.5,
      `/${route} does not use the shared 46px toolbar (measured ${String(frame.toolbarHeight)}px)`,
    );
    assert.equal(frame.mainRadius, '18px', `/${route} is not on the shared content card`);
    assert.deepEqual(frame.documentScroll, frame.viewport, `/${route} scrolls the host window`);
    await page.screenshot({ path: `${screens}/${screenshot}` });
  }
  console.log(`✓ ${otherPages.length + 1} working routes share the toolbar, card and theme contract`);
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === null,
  );

  const thumb = () =>
    page
      .locator('[data-main-scroll]')
      .evaluate((element) => getComputedStyle(element, '::-webkit-scrollbar-thumb').backgroundColor);

  /*
   * The indicator is the same bar in both appearances (`ADR-0271`). 40% ink,
   * not 20%: at 20% inside a 4px visible width it measured as absent, which is
   * how a reader loses the length of the stream above them.
   */
  assert.equal(await thumb(), 'rgba(0, 0, 0, 0)', 'the idle dark scrollbar is visible');
  await page.locator('[data-main-scroll]').evaluate((element) => {
    element.scrollTop = 200;
  });
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === 'true',
  );
  assert.equal(await thumb(), 'rgba(255, 255, 255, 0.4)', 'scrolling does not reveal the dark thumb');
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === null,
  );
  await page.locator('[data-main-scroll]').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });

  const dark = page.getByRole('button', { name: '当前为深色，切换到浅色' });
  assert.equal(await dark.getAttribute('aria-pressed'), 'true');
  await dark.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  assert.equal(
    await page.evaluate(() => document.documentElement.dataset.uiTheme),
    'mist',
    'changing appearance also replaced the interface theme',
  );
  assert.equal(await page.evaluate(() => localStorage.getItem('orgdown.appearance')), 'light');
  assert.equal(
    await page.evaluate(() => localStorage.getItem('orgdown.interfaceTheme')),
    'mist',
    'the interface theme is not cached for the next paint',
  );
  /*
   * Mist's bar is a scroll indicator, not furniture: idle it is transparent,
   * and moving the content shows it for a moment. Both halves are the rule
   * (`docs/design-system.md` §2), so both are measured — and "idle" is waited
   * for rather than assumed, because the scroll above this point is still
   * fading out when the appearance changes.
   */
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === null,
  );
  assert.equal(await thumb(), 'rgba(0, 0, 0, 0)', 'the idle scrollbar is visible');
  await page.locator('[data-main-scroll]').evaluate((element) => {
    element.scrollTop = 200;
  });
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === 'true',
  );
  assert.equal(await thumb(), 'rgba(17, 24, 39, 0.4)', 'scrolling does not reveal the light thumb');
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === null,
  );
  assert.equal(await thumb(), 'rgba(0, 0, 0, 0)', 'the scrollbar never fades back out');
  await page.locator('[data-main-scroll]').evaluate((element) => {
    element.scrollTop = 0;
  });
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
    'mist',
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
  // The chat is a dock beside the card, not a second card (`ADR-0266`).
  assert.equal(chatCard.radius, '0px');
  await page.getByRole('button', { name: '收起对话' }).click();
  console.log('✓ chat: a dock at the card’s edge, not a second raised card');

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

  /*
   * Appearance belongs to the window chrome (`ADR-0268`), not to the drawer:
   * close the drawer and switch from the strip that stays on screen.
   */
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: '当前为浅色，切换到深色' }).click();
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${screens}/live-mobile-dark.png` });
  console.log('✓ mobile: shared frosted drawer, fixed bar and dark appearance');
  console.log(`screenshots: ${screens}`);
} finally {
  await browser.close();
}
