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
    const dragRow = document.querySelector('.window-drag-row');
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
      fakeTrafficLights: document.querySelectorAll('.traffic, .window-row').length,
      dragRowDisplay: dragRow === null ? null : getComputedStyle(dragRow).display,
      dragRowHeight: dragRow === null ? null : dragRow.getBoundingClientRect().height,
      dragRowRegion: regionOf(dragRow),
      topbarRegion: regionOf(topbar),
      topbarButtonRegion: regionOf(topbarButton),
    };
  });

  assert.equal(boundary.host, 'electron', 'the renderer did not identify the Electron host');
  assert.equal(boundary.platform, 'darwin', 'the renderer lost the native macOS platform');
  assert.equal(boundary.canvasPadding, '0px', 'the application painted a simulated window inset');
  assert.equal(boundary.canvasBefore, 'none', 'the application painted a second window edge');
  assert.equal(boundary.fakeTrafficLights, 0, 'the renderer drew its own traffic lights');
  assert.equal(boundary.dragRowDisplay, 'block', 'native traffic lights have no reserved strip');
  assert.equal(boundary.dragRowHeight, 38, 'the native title-bar strip has the wrong height');
  assert.equal(boundary.dragRowRegion, 'drag', 'the native title-bar strip cannot drag the window');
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

  console.log('✓ Electron host: one native window, one empty 38px drag strip, no painted traffic lights');
  console.log('✓ topbar: drags the window; its buttons opt out and still take the click');
} finally {
  await application.close();
  rmSync(workspace, { recursive: true, force: true });
  rmSync(userData, { recursive: true, force: true });
}
