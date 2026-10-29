#!/usr/bin/env node
/**
 * A browser for the probes that live in this repository.
 *
 * A probe is a file under `scripts/` that runs through `scripts/ui-probe.mjs`
 * (which starts the application and sets `ORG_BASE`), so the two things every
 * probe needs are the same two things: Playwright, and a Chromium to drive.
 * Neither is a declared dependency — Playwright is installed in the store for
 * looking at screens by hand, and the browser is in Playwright's own cache — so
 * finding them is written down once here instead of in every probe.
 */

import { createRequire } from 'node:module';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = join(fileURLToPath(import.meta.url), '..', '..', '..');

/**
 * Playwright, from the usual place or from pnpm's store.
 * @returns The module.
 */
const playwrightOf = () => {
  try {
    return require('playwright');
  } catch {
    const store = join(repoRoot, 'node_modules', '.pnpm');
    const found = existsSync(store)
      ? readdirSync(store)
          .filter((name) => name.startsWith('playwright@'))
          .map((name) => join(store, name, 'node_modules', 'playwright'))
      : [];
    if (found.length === 0) {
      throw new Error('playwright is not installed; run `pnpm install` in the repository root');
    }
    return require(found[0]);
  }
};

/**
 * The Chromium Playwright should drive.
 *
 * The browser Playwright expects is preferred; when that revision is not the one
 * in the cache (an older Playwright beside a newer download), the newest
 * `chromium-*` in the cache is used instead of failing.
 *
 * @param chromium - Playwright's chromium launcher.
 * @returns An executable path, or `undefined` to let Playwright decide.
 */
const chromiumPathOf = (chromium) => {
  const expected = chromium.executablePath();
  if (typeof expected === 'string' && existsSync(expected)) {
    return expected;
  }

  const cache = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!existsSync(cache)) {
    return undefined;
  }
  const revisions = readdirSync(cache)
    .filter((name) => name.startsWith('chromium-'))
    .sort((left, right) => Number(right.slice('chromium-'.length)) - Number(left.slice('chromium-'.length)));
  for (const revision of revisions) {
    const candidate = join(
      cache,
      revision,
      'chrome-mac-arm64',
      'Google Chrome for Testing.app',
      'Contents',
      'MacOS',
      'Google Chrome for Testing',
    );
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
};

/**
 * Launches a browser and opens one page.
 *
 * @param options - `viewport`, `deviceScaleFactor`, and the two options that
 *   decide what the page *reports* about its pointer: `hasTouch` and `isMobile`.
 *   Chromium answers `(hover: none)` and `(pointer: coarse)` when they are on,
 *   which is what a rule written for a finger is written against
 *   (`ADR-0123`: controls that wait for a pointer have to exist without one).
 *   `args` are Chromium's own switches, for the probes that need the browser to
 *   *be* something the machine is not — a microphone that exists
 *   (`--use-fake-device-for-media-stream`) is the only one so far (`ADR-0259`).
 * @returns The browser and the page.
 */
export const openPage = async (options = {}) => {
  const playwright = playwrightOf();
  const executablePath = chromiumPathOf(playwright.chromium);
  const browser = await playwright.chromium.launch({
    ...(executablePath === undefined ? {} : { executablePath }),
    ...(options.args === undefined ? {} : { args: options.args }),
  });
  /*
   * The context is made explicitly: `browser.newPage()` accepts the same
   * options, but the installed Playwright drops `hasTouch` and `isMobile` on
   * the way, so a probe that emulates a finger would silently measure a mouse.
   */
  const context = await browser.newContext({
    viewport: options.viewport ?? { width: 1280, height: 900 },
    deviceScaleFactor: options.deviceScaleFactor ?? 2,
    hasTouch: options.hasTouch ?? false,
    isMobile: options.isMobile ?? false,
  });
  /*
   * The installed Chromium applies `hasTouch`/`isMobile` to every page of the
   * context but the first one: it reports `(hover: hover)` and no touch points
   * until a second page exists. A probe measuring a finger therefore opens a
   * throwaway page first and measures the next one.
   */
  if (options.hasTouch === true) {
    await context.newPage();
  }
  const page = await context.newPage();
  return { browser, page };
};

/**
 * Waits until the workspace behind the screen is open.
 *
 * A page paints its toolbar before its files arrive, so a probe that acts on the
 * first frame writes into a workspace that has not resolved yet — a settings
 * choice lands nowhere, a list reads empty, and the failure looks like the
 * screen's. The shell states the lifecycle on its root (`data-workspace-status`,
 * `WorkspaceStatus`), so this waits for that fact instead of for a number of
 * milliseconds: `resolving` is the only state a probe cannot act in.
 *
 * @param page - The page a probe is driving.
 */
export const waitForWorkspace = async (page) => {
  await page
    .locator('[data-workspace-status]:not([data-workspace-status="resolving"])')
    .first()
    .waitFor({ timeout: 20000 });
};
