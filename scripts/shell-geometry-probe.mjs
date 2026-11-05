#!/usr/bin/env node
/**
 * Holds the prototype shell at every supported window width.
 *
 * The visual authority is `docs/design/prototype/`. The browser is not the
 * prototype's simulated desktop, so the probe measures the shell inside the
 * host viewport: one 46px chrome holding the rail fold, history, Home and open
 * document tabs, a 176px transparent rail from 1024px, one 18px work card
 * beginning directly below the chrome, and a page-local context map only when
 * the desktop rail folds away or the window itself is narrow.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/shell-geometry-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const screens = join('.tmp', 'redesign', 'sidebar-prototype');
mkdirSync(screens, { recursive: true });

const SIZES = [
  [1440, 900],
  [1180, 820],
  [1024, 768],
  [1023, 768],
  [390, 844],
];

const { browser, page } = await openPage({ viewport: { width: 1440, height: 900 } });

/** Reports the frame and the two navigation surfaces. */
const measureShell = () =>
  page.evaluate(() => {
    const read = (selector) => {
      const element = document.querySelector(selector);
      if (element === null) {
        return null;
      }
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        right: rect.right,
        bottom: rect.bottom,
        display: style.display,
        background: style.backgroundColor,
        image: style.backgroundImage,
        radius: style.borderTopLeftRadius,
        borderRight: style.borderRightWidth,
        backdrop: style.backdropFilter,
      };
    };
    const visible = (value) =>
      value !== null && value.display !== 'none' && value.width > 1 && value.height > 1;
    const rail = read('aside[aria-label="工作区"]');
    const slot = read('[data-sidebar-slot]');
    const tabs = read('[data-document-tabs]');
    const chrome = read('[data-app-chrome]');
    const leftControls = read('[data-chrome-left-controls]');
    const main = read('main');
    const pageNav = read('[data-page-context-nav]');
    return {
      viewport: { width: innerWidth, height: innerHeight },
      chrome,
      leftControls,
      rail,
      slot,
      tabs,
      documentTabs: document.querySelectorAll('[data-document-tab]').length,
      railVisible: visible(slot) && visible(rail),
      pageNav,
      pageNavVisible: visible(pageNav),
      contextMode:
        document.querySelector('[data-sidebar-context]')?.getAttribute('data-sidebar-context') ??
        null,
      main,
      tabsInChrome:
        chrome !== null &&
        document.querySelector('[data-app-chrome]')?.contains(
          document.querySelector('[data-document-tabs]'),
        ) === true,
      compactBar: read('nav[aria-label="主要去处"]'),
      horizontalOverflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });

/** Measures the settings page's panel, margin fallback and label wrapping. */
const measureSettings = () =>
  page.evaluate(() => {
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    const layout = document.querySelector('[data-settings-layout]');
    const panel = document.querySelector('[data-settings-panel]');
    const pageNav = document.querySelector('[data-page-context-nav]');
    const railNav = document.querySelector('aside[aria-label="工作区"] [data-sidebar-context] nav');
    if (layout === null || panel === null) {
      return null;
    }

    const labels = [...document.querySelectorAll('[data-settings-surface] p.text-ui')];
    const wrappedLabels = labels
      .map((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return {
          text: (label.textContent ?? '').trim(),
          lines: range.getClientRects().length,
        };
      })
      .filter((label) => label.lines !== 1);
    const style = getComputedStyle(layout);

    return {
      layout: box(layout),
      panel: box(panel),
      layoutDisplay: style.display,
      layoutColumns: style.gridTemplateColumns,
      pageNavVisible:
        pageNav !== null &&
        getComputedStyle(pageNav).display !== 'none' &&
        pageNav.getBoundingClientRect().width > 1,
      railContextVisible:
        railNav !== null &&
        getComputedStyle(railNav).display !== 'none' &&
        railNav.getBoundingClientRect().width > 1,
      wrappedLabels,
      horizontalOverflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });

/** Waits for responsive layout and shell transitions to settle. */
const settle = async () => {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );
  await page.waitForTimeout(220);
};

/** Opens a route in the demo workspace and waits for its shell. */
const openRoute = async (route) => {
  await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
  await waitForWorkspace(page);
  await page.getByRole('main').waitFor();
  await settle();
};

const near = (actual, expected, message) => {
  assert.ok(
    typeof actual === 'number' && Math.abs(actual - expected) <= 0.5,
    `${message}: ${String(actual)}px, expected ${String(expected)}px`,
  );
};

try {
  await page.addInitScript(() => localStorage.setItem('orgdown.appearance', 'light'));
  await openRoute('/settings?section=settings-appearance');
  await page
    .getByRole('group', { name: '明暗' })
    .getByRole('button', { name: '浅色' })
    .click();
  await settle();
  await openRoute('/tasks?list=important');
  const expand = page.getByRole('button', { name: '展开侧栏' });
  if (await expand.isVisible().catch(() => false)) {
    await expand.click();
    await settle();
  }

  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await settle();
    const shell = await measureShell();
    assert.equal(shell.horizontalOverflow, false, `${width}px: the window scrolls sideways`);
    near(shell.chrome?.height, 46, `${width}px chrome height`);
    near(shell.main?.y, 46, `${width}px work-card y`);
    assert.equal(
      shell.documentTabs,
      0,
      `${width}px: a system page became an open-document tab`,
    );

    if (width >= 1024) {
      assert.equal(shell.railVisible, true, `${width}px: the rail is missing`);
      near(shell.slot?.width, 176, `${width}px sidebar slot`);
      near(shell.rail?.x, 12, `${width}px rail x`);
      near(shell.rail?.y, 46, `${width}px rail y`);
      near(shell.rail?.width, 176, `${width}px rail width`);
      near(shell.rail?.bottom, height - 12, `${width}px rail bottom`);
      assert.equal(shell.rail?.background, 'rgba(0, 0, 0, 0)', `${width}px rail paints a surface`);
      assert.equal(shell.rail?.image, 'none', `${width}px rail paints a gradient`);
      assert.equal(shell.rail?.radius, '0px', `${width}px rail is a floating card`);
      assert.equal(shell.rail?.borderRight, '0px', `${width}px rail draws a divider`);
      assert.equal(shell.rail?.backdrop, 'none', `${width}px rail is still glass`);
      assert.equal(shell.pageNavVisible, false, `${width}px duplicates the rail context on the page`);
      assert.equal(shell.contextMode, 'tasks', `${width}px does not extend the active rail function`);
      near(
        shell.leftControls?.right,
        shell.rail?.right,
        `${width}px chrome controls do not end on the rail edge`,
      );
      near(shell.main?.x, (shell.rail?.right ?? 0) + 10, `${width}px work-card x`);
      near(shell.main?.y, shell.chrome?.bottom ?? 46, `${width}px work-card y`);
      near(shell.main?.right, width - 12, `${width}px work-card right`);
      near(shell.main?.bottom, height - 12, `${width}px work-card bottom`);
    } else {
      assert.equal(shell.railVisible, false, `${width}px: the rail still takes a column`);
      assert.equal(shell.pageNavVisible, true, `${width}px: the page lost its context map`);
      near(shell.main?.x, 12, `${width}px work-card x`);
      near(shell.main?.right, width - 12, `${width}px work-card right`);
      near(shell.main?.y, shell.chrome?.bottom ?? 46, `${width}px work-card y`);
    }

    assert.equal(shell.tabsInChrome, shell.tabs !== null, `${width}px open-document tabs left chrome`);
    assert.equal(shell.main?.radius, '18px', `${width}px work card is not 18px`);
    await page.screenshot({
      path: join(screens, `tasks-${String(width)}x${String(height)}-light.png`),
    });
    console.log(
      `${width}×${height}: chrome ${Math.round(shell.chrome?.height ?? 0)}px · rail ${
        shell.railVisible ? Math.round(shell.rail?.width ?? 0) : 0
      }px · card ${Math.round(shell.main?.width ?? 0)}×${Math.round(
        shell.main?.height ?? 0,
      )} · context ${shell.contextMode ?? 'none'}`,
    );
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await openRoute('/tasks?list=important');
  await page.getByRole('button', { name: '收起侧栏' }).click();
  await settle();
  const folded = await measureShell();
  assert.equal(folded.railVisible, false, 'the folded desktop rail still occupies the window');
  near(folded.slot?.width, 0, 'folded sidebar width');
  near(folded.main?.x, 12, 'work-card x after folding');
  assert.equal(
    folded.pageNavVisible,
    true,
    'folding the desktop rail removed all page-local navigation',
  );
  near(folded.main?.y, folded.chrome?.bottom ?? 46, 'folding the rail moved the work card');
  await page.getByRole('button', { name: '展开侧栏' }).click();
  await settle();
  const unfolded = await measureShell();
  assert.equal(unfolded.railVisible, true, 'the rail did not return');
  near(unfolded.slot?.width, 176, 'restored sidebar width');
  near(unfolded.main?.x, 198, 'work-card x after restoring');
  assert.equal(
    unfolded.pageNavVisible,
    false,
    'the page-local navigation duplicates the restored rail',
  );
  console.log('✓ sidebar: folds to zero, exposes page navigation, and restores at 176px');

  const routes = [
    ['/timeline', null],
    ['/notes', 'notes'],
    ['/settings?section=settings-appearance', 'settings'],
  ];
  for (const [route, context] of routes) {
    await openRoute(route);
    const shell = await measureShell();
    assert.equal(shell.contextMode, context, `${route} has the wrong rail subject`);
    assert.equal(shell.railVisible, true, `${route} lost the rail`);
    assert.equal(shell.pageNavVisible, false, `${route} duplicates rail navigation on the page`);
  }

  await openRoute('/settings?section=settings-appearance');
  await page
    .getByRole('group', { name: '明暗' })
    .getByRole('button', { name: '深色' })
    .click();
  await settle();
  const dark = await measureShell();
  assert.equal(dark.railVisible, true, 'the dark appearance lost the rail');
  assert.equal(dark.rail?.background, 'rgba(0, 0, 0, 0)', 'the dark rail paints a surface');
  await page.screenshot({ path: join(screens, 'settings-1440x900-dark.png') });

  await page
    .getByRole('group', { name: '明暗' })
    .getByRole('button', { name: '浅色' })
    .click();
  await settle();

  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await openRoute('/settings?section=settings-appearance');
    const settings = await measureSettings();
    assert.notEqual(settings, null, `${width}px settings: no page frame`);
    assert.equal(settings.horizontalOverflow, false, `${width}px settings: the page scrolls sideways`);
    assert.equal(settings.layoutDisplay, 'block', `${width}px settings: the page is still a column grid`);
    assert.equal(settings.layoutColumns, 'none', `${width}px settings: a hidden margin still owns a column`);
    assert.equal(
      settings.pageNavVisible,
      width < 1024,
      `${width}px settings: the page-local settings margin has the wrong visibility`,
    );
    assert.equal(
      settings.railContextVisible,
      width >= 1024,
      `${width}px settings: the rail does not name the settings section`,
    );
    assert.ok(
      settings.panel.width >= 280,
      `${width}px settings: the panel collapsed to ${settings.panel.width.toFixed(1)}px`,
    );
    near(
      settings.panel.x,
      settings.layout.x,
      `${width}px settings: the panel does not begin at the page margin`,
    );
    assert.deepEqual(
      settings.wrappedLabels,
      [],
      `${width}px settings: setting names wrapped: ${JSON.stringify(settings.wrappedLabels)}`,
    );
    await page.screenshot({
      path: join(screens, `settings-${String(width)}x${String(height)}-light.png`),
    });
    console.log(
      `${width}×${height}: settings panel ${Math.round(settings.panel.width)}px · ${
        settings.railContextVisible ? 'rail context' : 'page context'
      } · labels one line`,
    );
  }

  console.log(
    '\nPrototype shell: one 46px chrome, foldable 176px rail, 18px work card ✓',
  );
  console.log(`screenshots: ${screens}`);
} finally {
  await browser.close();
}
