#!/usr/bin/env node
/**
 * Checks where the host window ends and the application begins.
 *
 * A prototype can put a simulated macOS window on a dark desktop so a browser
 * can show the intended context. That frame is not product UI: the host owns the
 * window, and the application fills its viewport (`ADR-0266`). This probe opens
 * the **packaged** application and asks the renderer to prove it:
 * Electron identifies itself, reserves the native title-bar strip, paints no
 * traffic lights of its own, and leaves the controls inside the topbar
 * clickable even though the strip around them drags the window.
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
  env: { ...process.env, ORGDOWN_USER_DATA: userData },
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

  await page.getByRole('main').waitFor({ timeout: 20_000 });
  await page.waitForTimeout(800);

  const boundary = await page.evaluate(() => {
    const canvas = document.querySelector('.app-canvas');
    const chrome = document.querySelector('[data-app-chrome]');
    const chromeButton = chrome?.querySelector('button');
    const topbar = document.querySelector('[data-app-topbar]');
    const topbarButton = topbar?.querySelector('button');
    const regionOf = (element) =>
      element === null || element === undefined
        ? null
        : getComputedStyle(element).getPropertyValue('-webkit-app-region').trim();
    return {
      host: document.documentElement.dataset.host,
      platform: document.documentElement.dataset.platform ?? null,
      canvasPadding: canvas === null ? null : getComputedStyle(canvas).padding,
      canvasBefore: canvas === null ? null : getComputedStyle(canvas, '::before').content,
      canvasImage: canvas === null ? null : getComputedStyle(canvas).backgroundImage,
      fakeTrafficLights: document.querySelectorAll('.traffic, .window-row').length,
      chromeHeight: chrome === null ? null : chrome.getBoundingClientRect().height,
      chromeRegion: regionOf(chrome),
      chromePaddingLeft: chrome === null ? null : getComputedStyle(chrome).paddingLeft,
      chromeButtonRegion: regionOf(chromeButton),
      topbarRegion: regionOf(topbar),
      topbarButtonRegion: regionOf(topbarButton),
    };
  });

  assert.equal(boundary.host, 'electron', 'the renderer did not identify the Electron host');
  assert.equal(boundary.platform, 'darwin', 'the renderer lost the native macOS platform');
  assert.equal(boundary.canvasPadding, '0px', 'the application painted a simulated window inset');
  assert.equal(boundary.canvasBefore, 'none', 'the application painted a second window edge');
  assert.equal(boundary.canvasImage, 'none', 'the window plane paints a gradient');
  assert.equal(boundary.fakeTrafficLights, 0, 'the renderer drew its own traffic lights');
  /*
   * `ADR-0268`: the window's 46px chrome is the drag strip, and it reserves the
   * width the native traffic lights draw into.
   */
  assert.ok(
    boundary.chromeHeight !== null && Math.abs(boundary.chromeHeight - 46) < 0.5,
    'the window chrome is not 46px high',
  );
  assert.equal(boundary.chromeRegion, 'drag', 'the window chrome cannot drag the window');
  assert.equal(
    boundary.chromePaddingLeft,
    '84px',
    'the chrome does not reserve the native traffic lights',
  );
  assert.equal(
    boundary.chromeButtonRegion,
    'no-drag',
    'a chrome control would swallow its own click',
  );
  assert.equal(boundary.topbarRegion, 'drag', 'the page topbar is not part of the drag region');
  assert.equal(
    boundary.topbarButtonRegion,
    'no-drag',
    'a control inside the drag region would swallow its own click',
  );

  /*
   * The boundary is only useful if an ordinary control still works where the
   * surrounding surface drags the window.
   */
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  const search = page.getByRole('textbox', { name: '搜索工作区' });
  await search.waitFor();
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);
  await page.keyboard.press('Escape');

  console.log('✓ Electron host: one native window, one 46px chrome strip, no painted traffic lights');
  console.log('✓ topbar: drags the window; its buttons opt out and still take the click');
} finally {
  await application.close();
  rmSync(workspace, { recursive: true, force: true });
  rmSync(userData, { recursive: true, force: true });
}
