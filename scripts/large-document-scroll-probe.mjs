#!/usr/bin/env node
/**
 * Whether a large document scrolls continuously under a real wheel gesture.
 *
 * CodeMirror estimates the height of lines it has not measured yet. When a
 * visible heading, code line or other special line changes that estimate for
 * the whole document, CodeMirror corrects the outer scroll position by the
 * same amount. The result is not a slow frame: the reader is suddenly moved
 * thousands of pixels away from the line they were reading.
 *
 * This probe builds a large Org file with the kinds of lines that have their
 * own height, opens it in the packaged application, and sends a real sequence
 * of wheel events. A single wheel step is allowed a small line-level
 * correction; it must not jump by another viewport or rewrite the document's
 * estimated height by thousands of pixels.
 *
 * ```bash
 * pnpm verify
 * node scripts/large-document-scroll-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const LINES = 23_000;
const WHEEL_STEPS = 240;
const WHEEL_PX = 600;
/**
 * A measured line can change the next estimate by a few dozen pixels. A jump
 * beyond this is the whole-document estimate changing, not one line settling.
 */
const MAX_STEP_PX = WHEEL_PX + 160;
const MAX_HEIGHT_DELTA_PX = 5_000;

const workspace = mkdtempSync(join(tmpdir(), 'orgdown-large-scroll-'));
const userData = mkdtempSync(join(tmpdir(), 'orgdown-large-scroll-data-'));
const port = 4400 + (process.pid % 100);
const origin = `http://127.0.0.1:${port}`;
const notePath = join(workspace, 'notes/big-note.org');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/**
 * Builds ordinary prose mixed with lines whose measured height differs from
 * body text: headings, drawers, tables and source blocks.
 */
const buildNote = () => {
  const lines = ['#+TITLE: Large scroll probe', '#+SUBTITLE: Height-map continuity', ''];
  for (let index = 1; index <= LINES; index += 1) {
    if (index % 40 === 1) {
      lines.push(`${'*'.repeat((Math.floor(index / 40) % 3) + 1)} Section ${index}`);
    } else if (index % 40 === 2) {
      lines.push('  :PROPERTIES:');
      lines.push(`  :ID: section-${index}`);
      lines.push('  :END:');
    } else if (index % 40 === 5) {
      lines.push('  #+begin_src js');
      lines.push('  const measured = true;');
      lines.push('  #+end_src');
    } else if (index % 40 === 9) {
      lines.push('  | name | value |');
      lines.push('  |------+-------|');
      lines.push('  | row  | value |');
    } else if (index % 40 === 13) {
      lines.push(`  #+download: image-${index}.png`);
    } else {
      lines.push(
        `  Paragraph ${index} keeps ordinary body rhythm so unseen lines have one stable fallback.`,
      );
    }
  }
  return `${lines.join('\n')}\n`;
};

rmSync(workspace, { recursive: true, force: true });
rmSync(userData, { recursive: true, force: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });
writeFileSync(notePath, buildNote());

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: {
    ...process.env,
    ELECTRON_RUN_AS_NODE: undefined,
    ORGDOWN_BRIDGE_PORT: String(port),
    ORGDOWN_USER_DATA: userData,
  },
});

try {
  const page = await (async () => {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const found = application.windows().find((candidate) => !candidate.url().includes('capture='));
      if (found !== undefined) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error('the application window never appeared');
  })();

  await page.goto(`${origin}/notes/big-note`, { waitUntil: 'domcontentloaded' });
  await page.locator('.cm-content').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1_200);

  const firstLine = page.locator('.cm-line:visible').first();
  const lineBox = await firstLine.boundingBox();
  if (lineBox === null) {
    throw new Error('the editor did not lay out a visible line');
  }
  await page.mouse.click(lineBox.x + 20, lineBox.y + 5);
  await page.waitForFunction(
    () => document.activeElement?.classList.contains('cm-content') === true,
    undefined,
    { timeout: 30_000 },
  );
  await page.mouse.move(620, 420);

  const samples = [];
  for (let index = 0; index < WHEEL_STEPS; index += 1) {
    const before = await page.evaluate(() => {
      const scroll = document.querySelector('[data-main-scroll]');
      if (!(scroll instanceof HTMLElement)) {
        throw new Error('the content card has no scrollport');
      }
      return { top: scroll.scrollTop, height: scroll.scrollHeight };
    });
    await page.mouse.wheel(0, WHEEL_PX);
    await page.waitForTimeout(24);
    const after = await page.evaluate(() => {
      const scroll = document.querySelector('[data-main-scroll]');
      if (!(scroll instanceof HTMLElement)) {
        throw new Error('the content card has no scrollport');
      }
      return { top: scroll.scrollTop, height: scroll.scrollHeight };
    });
    samples.push({
      index,
      before,
      after,
      step: after.top - before.top,
      heightDelta: after.height - before.height,
    });
  }

  const anomalies = samples.filter(
    (sample) =>
      sample.step > MAX_STEP_PX ||
      sample.step < -60 ||
      Math.abs(sample.heightDelta) > MAX_HEIGHT_DELTA_PX,
  );
  const largest = samples.reduce(
    (best, sample) =>
      Math.abs(sample.step) > Math.abs(best.step) ? sample : best,
    samples[0],
  );

  console.log(
    `large document: ${LINES} lines, ${samples.length} wheel steps of ${WHEEL_PX}px`,
  );
  console.log(
    `largest step: ${largest.step.toFixed(1)}px, final: ${samples.at(-1).after.top.toFixed(1)}px`,
  );

  if (anomalies.length > 0) {
    for (const sample of anomalies.slice(0, 10)) {
      console.error(
        `jump at step ${sample.index}: ${sample.before.top.toFixed(1)} -> ` +
          `${sample.after.top.toFixed(1)} (${sample.step.toFixed(1)}px), ` +
          `height ${sample.before.height} -> ${sample.after.height}`,
      );
    }
    throw new Error(
      `${anomalies.length} of ${samples.length} wheel steps left the reader away from the gesture`,
    );
  }
} finally {
  await application.close();
  rmSync(workspace, { recursive: true, force: true });
  rmSync(userData, { recursive: true, force: true });
}
