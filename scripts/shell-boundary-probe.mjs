#!/usr/bin/env node
/**
 * Checks where the host window ends and the prototype shell begins.
 *
 * A browser prototype may draw a stage or a simulated macOS window so a
 * screenshot has context. That frame is not product UI: Electron owns the
 * window, and the renderer fills its viewport with a translucent stage, a
 * transparent rail and one raised work card (`ADR-0266`, `ADR-0268`,
 * `ADR-0317`).
 *
 * This probe opens the packaged application and asks the renderer to prove it:
 * Electron identifies itself, reserves the native title-bar strip, paints no
 * traffic lights or second window edge, and leaves the controls inside the
 * draggable chrome clickable. It then measures the prototype geometry: one
 * 46px chrome that also holds any open-document tabs, a 176px transparent rail
 * and an 18px work card separated by 10px.
 *
 * Run after packaging:
 *
 * ```bash
 * pnpm --filter @orgdown/desktop dist
 * node scripts/shell-boundary-probe.mjs
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const workspace = mkdtempSync(join(tmpdir(), 'orgdown-shell-boundary-'));
const userData = mkdtempSync(join(tmpdir(), 'orgdown-shell-boundary-data-'));
const bridgePort = 4479;
const launchEnv = { ...process.env };
/*
 * Some agent runtimes export Electron's Node-only switch to every child. The
 * packaged application must launch as Electron here, not as a Node process
 * pointed at the bundle.
 */
delete launchEnv.ELECTRON_RUN_AS_NODE;
const now = new Date();
const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
  now.getDate(),
).padStart(2, '0')}`;

mkdirSync(join(workspace, 'journal', String(now.getFullYear())), { recursive: true });
writeFileSync(
  join(workspace, 'journal', String(now.getFullYear()), `${day}.org`),
  [`#+TITLE: ${day}`, '', `* ${day}`, '** 09:00 shell-boundary', '  一条用于窗口边界探针的记录。', ''].join(
    '\n',
  ),
);
const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: {
    ...launchEnv,
    ORGDOWN_USER_DATA: userData,
    ORGDOWN_PROBE_HIDDEN: '1',
    ORGDOWN_BRIDGE_PORT: String(bridgePort),
  },
});

try {
  const page = await (async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const found = application.windows().find((candidate) => !candidate.url().includes('capture='));
      if (found !== undefined) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('the application window never appeared');
  })();

  /*
   * A fresh user-data directory opens the welcome surface. Enter the workspace
   * before looking for the application chrome.
   */
  const enterJournal = page.getByRole('button', { name: '进入随记', exact: true });
  for (let index = 0; index < (await enterJournal.count()); index += 1) {
    const action = enterJournal.nth(index);
    if (await action.isVisible()) {
      await action.click();
      break;
    }
  }
  await page.locator('[data-app-chrome]').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(800);

  const nativeWindow = await application.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows().find((candidate) => !candidate.isDestroyed());
    return {
      trafficLightPosition: window?.getWindowButtonPosition() ?? null,
    };
  });

  const boundary = await page.evaluate(() => {
    const read = (selector) => {
      const element = document.querySelector(selector);
      if (element === null) {
        return null;
      }
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        rect: {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          right: rect.right,
          bottom: rect.bottom,
        },
        background: style.backgroundColor,
        image: style.backgroundImage,
        radius: style.borderTopLeftRadius,
        borderRight: style.borderRightWidth,
        backdrop: style.backdropFilter,
        paddingLeft: style.paddingLeft,
      };
    };
    const regionOf = (element) =>
      element === null || element === undefined
        ? null
        : getComputedStyle(element).getPropertyValue('-webkit-app-region').trim();
    const canvas = document.querySelector('.app-canvas');
    const chrome = document.querySelector('[data-app-chrome]');
    const topbar = document.querySelector('[data-app-topbar]');
    const chromeSidebarZone = document.querySelector('[data-chrome-sidebar-zone]');
    const chromeTabs = document.querySelector('[data-chrome-document-tabs]');
    return {
      host: document.documentElement.dataset.host,
      platform: document.documentElement.dataset.platform ?? null,
      viewport: { width: innerWidth, height: innerHeight },
      canvas: read('.app-canvas'),
      canvasBefore: canvas === null ? null : getComputedStyle(canvas, '::before').content,
      chrome: read('[data-app-chrome]'),
      leftControls: read('[data-chrome-left-controls]'),
      appHome: read('[data-app-home]'),
      sidebarFold: read(
        'button[aria-label="收起侧栏"], button[aria-label="展开侧栏"]',
      ),
      chromeFirstButton:
        chrome?.querySelector('button')?.getBoundingClientRect().toJSON() ?? null,
      chromeRegion: regionOf(chrome),
      chromeSidebarZoneRegion: regionOf(chromeSidebarZone),
      chromeTabsRegion: regionOf(chromeTabs),
      chromeButtonRegion: regionOf(chrome?.querySelector('button')),
      chromeButtonChildRegion: regionOf(chrome?.querySelector('button *')),
      topbarRegion: regionOf(topbar),
      topbarButtonRegion: regionOf(topbar?.querySelector('button')),
      rail: read('aside[aria-label="工作区"]'),
      tabs: read('[data-document-tabs]'),
      main: read('main'),
      fakeTrafficLights: document.querySelectorAll('.traffic, .window-row').length,
      workPane: document.querySelector('[data-work-pane]') !== null,
      sidebarChrome: document.querySelector('[data-sidebar-chrome]') !== null,
      windowInspector: document.querySelector('[data-app-inspector]') !== null,
    };
  });

  assert.equal(boundary.host, 'electron', 'the renderer did not identify the Electron host');
  assert.equal(boundary.platform, 'darwin', 'the renderer lost the native macOS platform');
  assert.equal(boundary.canvas?.paddingLeft, '0px', 'the application painted a simulated window inset');
  assert.equal(boundary.canvasBefore, 'none', 'the application painted a second window edge');
  assert.match(
    boundary.canvas?.image ?? '',
    /linear-gradient/u,
    'the Electron stage lost its translucent environmental gradient',
  );
  assert.equal(boundary.fakeTrafficLights, 0, 'the renderer drew its own traffic lights');
  assert.equal(boundary.workPane, false, 'the renderer restored the retired work-pane material');
  assert.equal(boundary.sidebarChrome, false, 'the rail draws a second window chrome row');
  assert.equal(boundary.windowInspector, false, 'the renderer restored the window inspector');

  assert.ok(
    boundary.rail !== null &&
      Math.abs(boundary.rail.rect.x - 12) < 0.5 &&
      Math.abs(boundary.rail.rect.y - 46) < 0.5 &&
      Math.abs(boundary.rail.rect.width - 176) < 0.5 &&
      Math.abs(boundary.rail.rect.bottom - (boundary.viewport.height - 12)) < 0.5,
    `the rail is not the prototype's 176px transparent column (measured ${JSON.stringify(
      boundary.rail?.rect,
    )})`,
  );
  assert.equal(boundary.rail?.background, 'rgba(0, 0, 0, 0)', 'the rail paints a material');
  assert.equal(boundary.rail?.image, 'none', 'the rail paints a gradient');
  assert.equal(boundary.rail?.radius, '0px', 'the rail is a floating card');
  assert.equal(boundary.rail?.borderRight, '0px', 'the rail draws a divider');
  assert.equal(boundary.rail?.backdrop, 'none', 'the rail still filters the plane behind it');

  assert.ok(
    boundary.main !== null &&
      boundary.rail !== null &&
      Math.abs(boundary.main.rect.x - (boundary.rail.rect.right + 10)) < 0.5 &&
      Math.abs(boundary.main.rect.y - 46) < 0.5 &&
      Math.abs(boundary.main.rect.right - (boundary.viewport.width - 12)) < 0.5 &&
      Math.abs(boundary.main.rect.bottom - (boundary.viewport.height - 12)) < 0.5,
    'the work card is not the one card in the prototype frame',
  );
  if (boundary.tabs !== null) {
    assert.ok(
      boundary.chrome !== null &&
        boundary.tabs.rect.x >= boundary.chrome.rect.x &&
        boundary.tabs.rect.right <= boundary.chrome.rect.right &&
        boundary.tabs.rect.y >= boundary.chrome.rect.y &&
        boundary.tabs.rect.bottom <= boundary.chrome.rect.bottom + 0.5,
      'the open-document tabs left the window chrome',
    );
  }
  assert.equal(boundary.main?.radius, '18px', 'the work card is not on the 18px prototype radius');

  assert.ok(
    boundary.chrome !== null && Math.abs(boundary.chrome.rect.height - 46) < 0.5,
    `the window chrome is ${String(boundary.chrome?.rect.height)}px high, not 46px`,
  );
  assert.ok(
    boundary.leftControls !== null &&
      boundary.rail !== null &&
      Math.abs(boundary.leftControls.rect.right - boundary.rail.rect.right) < 0.5,
    `the chrome controls do not end on the rail edge: ${JSON.stringify({
      controls: boundary.leftControls?.rect,
      rail: boundary.rail?.rect,
      appHome: boundary.appHome?.rect,
      fold: boundary.sidebarFold?.rect,
    })}`,
  );
  assert.equal(boundary.chromeRegion, 'drag', 'the window chrome cannot drag the window');
  assert.equal(
    boundary.chromeSidebarZoneRegion,
    'drag',
    'the chrome layout around the traffic lights leaves a hole in the drag surface',
  );
  assert.equal(
    boundary.chromeTabsRegion,
    'drag',
    'the empty part of the document-tab strip cannot drag the window',
  );
  assert.equal(
    boundary.chrome.paddingLeft,
    '84px',
    'the chrome does not reserve the native traffic-light strip',
  );
  assert.ok(
    boundary.chromeFirstButton !== null &&
      boundary.chromeFirstButton.x >= 84,
    'the sidebar control overlaps the native traffic-light reservation',
  );
  assert.ok(
    boundary.appHome !== null &&
      boundary.rail !== null &&
      boundary.chrome !== null &&
      boundary.appHome.rect.x >= boundary.rail.rect.x &&
      boundary.appHome.rect.right <= boundary.rail.rect.right &&
      boundary.appHome.rect.y >= boundary.chrome.rect.bottom,
    'the application mark is not the first row of the rail below the window chrome',
  );
  assert.equal(
    boundary.chromeButtonRegion,
    'no-drag',
    'a chrome control would swallow its own click',
  );
  assert.equal(
    boundary.chromeButtonChildRegion,
    'no-drag',
    'a control icon leaves part of its button inside the drag surface',
  );
  assert.equal(boundary.topbarRegion, 'drag', 'the page topbar is not part of the drag region');
  assert.equal(
    boundary.topbarButtonRegion,
    'no-drag',
    'a control inside the drag region would swallow its own click',
  );
  if (nativeWindow.trafficLightPosition !== null) {
    assert.ok(
      nativeWindow.trafficLightPosition.x > 0 && nativeWindow.trafficLightPosition.y > 0,
      'the native traffic lights are outside the chrome strip',
    );
  }

  /*
   * The boundary is only useful if an ordinary control still works where the
   * surrounding surface drags the window.
   */
  await page.getByRole('button', { name: '搜索' }).click();
  const search = page.getByRole('textbox', { name: '搜索工作区' });
  await search.waitFor();
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);

  console.log('✓ Electron host: translucent stage, native controls and no painted traffic lights');
  console.log('✓ frame: one 46px chrome, 176px transparent rail and one 18px work card');
  console.log('✓ topbar: drags the window; its buttons opt out and still take the click');
} finally {
  await application.close();
  rmSync(workspace, { recursive: true, force: true });
  rmSync(userData, { recursive: true, force: true });
}
