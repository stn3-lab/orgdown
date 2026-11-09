#!/usr/bin/env node
/**
 * Checks the Mist shell and its one-click appearance control in a browser.
 *
 * What a unit test cannot see is the frame itself: the translucent application
 * stage, the transparent 176px rail, the one raised work card, the card's own
 * scrollport, the composer pinned above it, and whether a chosen appearance
 * survives a reload. This probe measures those in real Chromium and leaves
 * light, dark and mobile screenshots for visual review.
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
  /*
   * Appearance is a workspace setting now, not a chrome control. Put the probe
   * on dark explicitly through that setting; the switch to light below still
   * exercises the real settings path.
   */
  if (!(await page.evaluate(() => document.documentElement.classList.contains('dark')))) {
    await page.goto(`${base}/settings?section=settings-appearance`, {
      waitUntil: 'networkidle',
    });
    await page.getByRole('button', { name: '深色' }).click();
    await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
    await page.getByRole('main').waitFor();
  }
  await page.waitForTimeout(250);

  const desktop = await page.evaluate(() => {
    const rail = document.querySelector('aside[aria-label="工作区"]');
    const main = document.querySelector('main');
    const canvas = main?.closest('.app-canvas');
    const chrome = document.querySelector('[data-app-chrome]');
    const tabs = document.querySelector('[data-document-tabs]');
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
    const token = (name, property, value = `var(${name})`) => {
      const swatch = document.createElement('span');
      swatch.style[property] = value;
      document.body.append(swatch);
      const computed = getComputedStyle(swatch);
      const result = {
        color: computed.backgroundColor,
        image: computed.backgroundImage,
        border: computed.borderTopColor,
        radius: computed.borderTopLeftRadius,
      };
      swatch.remove();
      return result;
    };
    return {
      title: document.title,
      host: document.documentElement.dataset.host,
      platform: document.documentElement.dataset.platform ?? null,
      uiTheme: document.documentElement.dataset.uiTheme,
      hasBrand: rail?.querySelector('[data-app-home]') !== null,
      railLogo: rail === null ? null : rail.querySelector('img[src="/logo.svg"]') !== null,
      railBorderRight: railStyle?.borderRightWidth,
      railBorderColor: railStyle?.borderRightColor,
      railBackground: railStyle?.backgroundColor,
      railImage: railStyle?.backgroundImage,
      railRadius: railStyle?.borderTopLeftRadius,
      railBackdrop: railStyle?.backdropFilter,
      railRect: rail?.getBoundingClientRect().toJSON() ?? null,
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
      expectedCanvas: token('--app-surface', 'background'),
      expectedPaper: token('--app-bg-content', 'background'),
      expectedPaperRadius: token('--app-content-radius', 'borderRadius'),
      expectedRailCard: token('--app-bg-rail-card', 'background'),
      chromeHeight: chrome?.getBoundingClientRect().height ?? null,
      chromeRect: chrome?.getBoundingClientRect().toJSON() ?? null,
      chromeDrag: chrome?.hasAttribute('data-window-drag') ?? false,
      tabsRect: tabs?.getBoundingClientRect().toJSON() ?? null,
      tabsInChrome: chrome?.contains(tabs) ?? false,
      fakeTraffic: document.querySelectorAll('.traffic, .window-row').length,
      sidebarChrome: document.querySelector('[data-sidebar-chrome]') !== null,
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
  /* The prototype's rail: identity, destinations, review card, settings. */
  assert.equal(desktop.hasBrand, true, 'the rail lost the workspace identity');
  assert.equal(desktop.railLogo, true, 'the rail lost the prototype mark');
  assert.equal(desktop.railBorderRight, '0px', 'the rail is still a bordered card');
  assert.equal(desktop.railBackground, 'rgba(0, 0, 0, 0)', 'the rail paints a second surface');
  assert.equal(desktop.railImage, 'none', 'the rail paints a gradient');
  assert.equal(desktop.railRadius, '0px', 'the rail is a floating rounded card');
  assert.equal(desktop.railBackdrop, 'none', 'the rail is still a glass pane');
  assert.ok(
    desktop.railRect !== null &&
      Math.abs(desktop.railRect.x - 12) < 0.5 &&
      Math.abs(desktop.railRect.width - 176) < 0.5 &&
      Math.abs(desktop.railRect.y - 46) < 0.5,
    `the rail is not the prototype's 176px column at 12,46 (measured ${JSON.stringify(
      desktop.railRect,
    )})`,
  );
  assert.ok(
    desktop.mainRect !== null &&
      desktop.railRect !== null &&
      desktop.chromeHeight !== null &&
      Math.abs(desktop.mainRect.x - (desktop.railRect.right + 10)) < 0.5 &&
      desktop.chromeRect !== null &&
      Math.abs(desktop.mainRect.y - desktop.chromeRect.bottom) < 0.5 &&
      Math.abs(desktop.mainRect.right - (desktop.viewport[0] - 12)) < 0.5 &&
      Math.abs(desktop.mainRect.bottom - (desktop.viewport[1] - 12)) < 0.5,
    'the work card is not the one 10px-from-the-rail surface in the prototype frame',
  );
  assert.ok(
    desktop.tabsRect === null || desktop.tabsRect.height === 0,
    'the journal carries an occupied document tab',
  );
  assert.ok(
    desktop.tabsRect === null || desktop.tabsInChrome,
    'the journal tab strip is detached from the window chrome',
  );
  /*
   * The review card is the prototype's one quiet object on the rail: one weekly
   * count, seven small bars and a two-word footer.
   */
  const insight = await page.evaluate(() => {
    const card = document.querySelector('[data-insight-card]');
    const rail = card?.closest('aside') ?? null;
    if (card === null || rail === null) {
      return null;
    }
    const style = getComputedStyle(card);
    const cardBox = card.getBoundingClientRect();
    const railBox = rail.getBoundingClientRect();
    const figure = card.querySelector('[data-insight-value="week"]');
    const sizeOf = (node) =>
      node === null ? 0 : Math.round(Number.parseFloat(getComputedStyle(node).fontSize));
    return {
      fill: style.backgroundColor,
      gradient: style.backgroundImage,
      radius: Math.round(Number.parseFloat(style.borderTopLeftRadius)),
      figure: figure?.textContent ?? '',
      figureSize: sizeOf(figure),
      bars: card.querySelectorAll('[data-activity-week] i').length,
      chart: card.querySelector('[data-activity-heatmap]') !== null,
      gradientCount: [...rail.querySelectorAll('*')].filter((node) =>
        getComputedStyle(node).backgroundImage.includes('linear-gradient'),
      ).length,
      overflows: cardBox.right > railBox.right + 0.5,
    };
  });
  assert.ok(insight !== null, 'the rail has no insight card');
  assert.equal(insight.gradient, 'none', 'the rail summary paints a gradient');
  assert.equal(
    insight.fill,
    desktop.expectedRailCard.color,
    'the rail summary is not the prototype rail card',
  );
  assert.equal(insight.radius, 9, 'the rail summary is not the prototype radius');
  assert.equal(insight.gradientCount, 0, 'the rail draws a gradient');
  assert.equal(insight.chart, false, 'the card still draws the old heatmap');
  assert.equal(insight.bars, 7, 'the rail summary does not show a seven-day shape');
  assert.equal(insight.overflows, false, 'the card is wider than the rail');
  assert.equal(insight.figureSize, 14, `the weekly figure is ${String(insight.figureSize)}px`);
  assert.match(insight.figure, /^[\d,]+$/u, `the weekly figure is not a count: 「${insight.figure}」`);
  console.log(`✓ rail summary: ${insight.figure} records · seven-day shape`);

  assert.match(desktop.canvasClass ?? '', /app-canvas/, 'the shared shell is missing');
  assert.equal(desktop.canvasPadding, '0px', 'the application still simulates a window inset');
  assert.equal(desktop.canvasBefore, 'none', 'the application still draws a second window edge');
  /*
   * The stage keeps the prototype's neutral colour while letting the host
   * material through. Its two radials and shallow gradient are environmental
   * depth, not a simulated wallpaper.
   */
  assert.match(
    desktop.canvasImage,
    /radial-gradient/u,
    'the application stage paints no environmental light',
  );
  assert.match(
    desktop.canvasImage,
    /linear-gradient/u,
    'the application stage paints no neutral gradient',
  );
  assert.match(
    desktop.expectedCanvas.color,
    /^rgba\(/u,
    'the application stage is an opaque rectangle',
  );
  assert.notEqual(
    desktop.expectedCanvas.color,
    'rgb(47, 48, 49)',
    'the application stage collapsed into the work-card graphite',
  );
  assert.ok(
    desktop.chromeHeight !== null && Math.abs(desktop.chromeHeight - 46) < 1,
    'the window chrome is not 46px high',
  );
  assert.equal(desktop.chromeDrag, true, 'the window chrome is not a drag region');
  assert.equal(desktop.fakeTraffic, 0, 'the browser draws fake macOS traffic lights');
  assert.equal(desktop.sidebarChrome, false, 'the rail draws a second window chrome row');
  assert.equal(desktop.pageScrollports, 1, 'the page has more than one content scrollport');
  assert.ok(
    desktop.topbarHeight !== null && Math.abs(desktop.topbarHeight - 46) < 1,
    'the shared page toolbar is not 46px high',
  );
  assert.equal(
    desktop.mainRadius,
    desktop.expectedPaperRadius.radius,
    'the content is not the window paper',
  );
  assert.equal(
    desktop.mainBackground,
    'rgb(47, 48, 49)',
    'dark work card is not graphite paper',
  );
  assert.equal(
    desktop.expectedPaper.color,
    'rgb(47, 48, 49)',
    'the paper token no longer names the dark graphite card',
  );
  assert.match(
    desktop.expectedCanvas.color,
    /rgba\(36, 37, 38/u,
    'the dark stage is not the intended #242526 graphite',
  );
  assert.notEqual(
    desktop.mainBackground,
    desktop.railBackground,
    'the rail and the work card collapsed into the same surface',
  );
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
  assert.equal(desktop.appearance, undefined, 'the chrome still carries an appearance toggle');
  assert.equal(desktop.dark, true);

  console.log('✓ web host: translucent stage, transparent rail and one 18px work card');
  console.log(
    `✓ scrollports: window ${desktop.viewport.join('×')}, card ${desktop.cardScroll?.slice(0, 2).join('×')}`,
  );

  /*
   * The desktop rail folds to zero width from the first chrome control and
   * returns to the prototype's 176px column. The work card takes back the
   * space without a second navigation grammar (`ADR-0317`).
   */
  const readSidebar = () =>
    page.evaluate(() => {
      const slot = document.querySelector('[data-sidebar-slot]');
      const main = document.querySelector('main');
      const slotBox = slot?.getBoundingClientRect() ?? null;
      return {
        state: document
          .querySelector('[data-sidebar-state]')
          ?.getAttribute('data-sidebar-state'),
        slotWidth: slotBox?.width ?? null,
        railVisible: slotBox !== null && slotBox.width > 1,
        mainX: main?.getBoundingClientRect().x ?? null,
      };
    });
  await page.getByRole('button', { name: '收起侧栏' }).click();
  await page.waitForTimeout(250);
  const collapsed = await readSidebar();
  assert.equal(collapsed.state, 'collapsed');
  assert.ok(
    collapsed.slotWidth !== null && collapsed.slotWidth < 0.5,
    `the folded rail still occupies ${String(collapsed.slotWidth)}px`,
  );
  assert.equal(collapsed.railVisible, false, 'the folded rail remains visible');
  assert.ok(
    collapsed.mainX !== null && Math.abs(collapsed.mainX - 12) <= 0.5,
    `the work card did not reclaim the rail width (x ${String(collapsed.mainX)})`,
  );
  await page.getByRole('button', { name: '展开侧栏' }).click();
  await page.waitForTimeout(250);
  const expanded = await readSidebar();
  assert.equal(expanded.state, 'expanded');
  assert.ok(
    expanded.slotWidth !== null && Math.abs(expanded.slotWidth - 176) <= 0.5,
    `the restored rail is ${String(expanded.slotWidth)}px wide`,
  );
  assert.equal(expanded.railVisible, true, 'the rail did not return');
  assert.ok(
    expanded.mainX !== null && Math.abs(expanded.mainX - 198) <= 0.5,
    `the work card did not return beside the rail (x ${String(expanded.mainX)})`,
  );
  console.log('✓ sidebar: folds to zero and restores the 176px prototype rail');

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
    'rgb(56, 57, 58)',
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
  /*
   * Lazy journal rows can grow the stream after the first assignment. Re-pin
   * until the composer reports the live end, instead of treating one scroll
   * position as a settled page.
   */
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.evaluate(() => {
      const scrollport = document.querySelector('[data-main-scroll]');
      if (scrollport !== null) {
        scrollport.scrollTop = scrollport.scrollHeight;
      }
    });
    try {
      await page.waitForFunction(
        () =>
          document.querySelector('[data-composer]')?.getAttribute('data-composer-floating') ===
          null,
        undefined,
        { timeout: 3_000 },
      );
      break;
    } catch (error) {
      if (attempt === 3) {
        throw error;
      }
    }
  }
  console.log(
    `✓ composer: inline record row, sticky at the live end, detached at ${Math.round(composerBefore.y)}`,
  );

  await page.screenshot({ path: `${screens}/live-dark.png` });

  /*
   * The shell is only a system if every destination inherits it. Visit the
   * working routes and measure the shared promises: one content scrollport, an
   * 18px work card, and a toolbar only where the destination has controls.
   * A destination without controls has no reason to draw an empty 46px strip.
   * The screenshots are kept beside the timeline so a later visual review does
   * not have to recreate them.
   */
  const otherPages = [
    ['tasks', 'live-tasks-dark.png', '18px'],
    ['insight', 'live-insight-dark.png', '18px'],
    ['notes', 'live-notes-dark.png', '0px'],
    ['settings', 'live-settings-dark.png', '18px'],
  ];
  for (const [route, screenshot, expectedRadius] of otherPages) {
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
      frame.toolbarHeight === null || Math.abs(frame.toolbarHeight - 46) < 1,
      `/${route} does not use the shared 46px toolbar when one is present ` +
        `(measured ${String(frame.toolbarHeight)}px)`,
    );
    assert.equal(
      frame.mainRadius,
      expectedRadius,
      `/${route} does not use its shared content surface`,
    );
    assert.deepEqual(frame.documentScroll, frame.viewport, `/${route} scrolls the host window`);
    await page.screenshot({ path: `${screens}/${screenshot}` });
  }
  console.log(
    `✓ ${otherPages.length + 1} working routes share the card and theme contract; ` +
      'toolbars appear only where a destination has controls',
  );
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
  assert.equal(
    await thumb(),
    'rgba(246, 243, 237, 0.32)',
    'scrolling does not reveal the dark thumb',
  );
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === null,
  );
  await page.locator('[data-main-scroll]').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });

  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector(
          'button[aria-label="当前为深色，切换到浅色"]',
        ) === null,
    ),
    true,
    'the chrome still carries a dark-to-light toggle',
  );
  await page.goto(`${base}/settings?section=settings-appearance`, { waitUntil: 'networkidle' });
  await page.getByRole('group', { name: '明暗' }).getByRole('button', { name: '浅色' }).click();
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
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();
  await page.waitForFunction(
    () => document.querySelector('[data-main-scroll]')?.getAttribute('data-scrolling') === null,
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
    await page.evaluate(() => document.documentElement.classList.contains('dark')),
    false,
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
  const chatPlane = await chat.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      position: style.position,
      radius: style.borderRadius,
      background: style.backgroundColor,
      borders: {
        top: style.borderTopWidth,
        right: style.borderRightWidth,
        bottom: style.borderBottomWidth,
        left: style.borderLeftWidth,
      },
      shadow: style.boxShadow,
    };
  });
  assert.equal(chatPlane.position, 'static');
  // The chat is a column of the shared plane, not a second card (`ADR-0317`).
  assert.equal(chatPlane.radius, '0px');
  assert.equal(chatPlane.background, 'rgba(0, 0, 0, 0)', 'the chat paints its own surface');
  assert.deepEqual(
    chatPlane.borders,
    { top: '0px', right: '0px', bottom: '0px', left: '0px' },
    'the chat draws a divider against the window',
  );
  assert.equal(chatPlane.shadow, 'none', 'the chat stands as a second raised card');
  await page.getByRole('button', { name: '收起对话' }).click();
  console.log('✓ chat: a column on the shared stage with no card or divider');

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

  /* Appearance is a workspace setting, including at the compact width. */
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'detached' });
  await page.goto(`${base}/settings?section=settings-appearance`, { waitUntil: 'networkidle' });
  await page.getByRole('group', { name: '明暗' }).getByRole('button', { name: '深色' }).click();
  await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${screens}/live-mobile-dark.png` });
  console.log('✓ mobile: shared frosted drawer, fixed bar and dark appearance');
  console.log(`screenshots: ${screens}`);
} finally {
  await browser.close();
}
