#!/usr/bin/env node
/**
 * Checks that a steady upward scroll through the journal stays continuous while
 * readings and CodeMirror views trade places (`ADR-0291`).
 *
 * React commits are not the end of the layout: CodeMirror measures itself a few
 * frames later. A probe that checks only after a timeout would miss that second
 * movement. This one advances eight pixels per frame, follows the record under
 * the reading line, and requires that record to move by the same eight pixels
 * from one frame to the next.
 *
 * Run with the realistic workspace:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/journal-scroll-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const STEP = 8;
const FRAMES = 260;
const VISIBLE_TOLERANCE = 2;

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.locator('[data-journal-entry]').first().waitFor();
  await page.waitForTimeout(500);

  const frames = await page.evaluate(
    async ({ frameCount, step }) => {
      const scroller = document.querySelector('[data-main-scroll]');
      if (scroller === null) {
        throw new Error('the journal has no scrollport');
      }

      const entries = () => [...document.querySelectorAll('[data-journal-entry]')];
      const editorCount = () => document.querySelectorAll('[data-journal-entry] .cm-editor').length;
      const editorIds = () =>
        [...document.querySelectorAll('[data-journal-entry] .cm-editor')]
          .map((editor) => editor.closest('[data-journal-entry]')?.getAttribute('data-entry-id'))
          .filter((id) => id !== null && id !== undefined);

      const readingAnchor = () => {
        const port = scroller.getBoundingClientRect();
        const line = port.top + scroller.clientHeight * 0.42;
        return (
          entries().find((entry) => {
            const box = entry.getBoundingClientRect();
            return box.top >= line && box.top < port.bottom;
          }) ?? entries().at(-1)
        );
      };

      scroller.dispatchEvent(new WheelEvent('wheel', { deltaY: -1 }));
      const samples = [];

      for (let frame = 0; frame < frameCount; frame += 1) {
        const anchor = readingAnchor();
        if (anchor === undefined) {
          break;
        }
        const id = anchor.getAttribute('data-entry-id');
        if (id === null) {
          break;
        }

        const portTop = scroller.getBoundingClientRect().top;
        const beforeScreen = anchor.getBoundingClientRect().top - portTop;
        const beforeTop = scroller.scrollTop;
        const beforeHeight = scroller.scrollHeight;
        const beforeEditorIds = editorIds();

        /*
         * One paint is enough to include React's commit, its layout effects and
         * the first CodeMirror measurement. The anchor deliberately settles for
         * two more frames, which the next samples then observe.
         */
        scroller.scrollTop -= step;
        await new Promise((resolve) => {
          requestAnimationFrame(() => {
            setTimeout(resolve, 0);
          });
        });

        const after = entries().find(
          (entry) => entry.getAttribute('data-entry-id') === id,
        );
        if (after === undefined) {
          break;
        }
        const afterEditorIds = editorIds();
        samples.push({
          frame,
          id,
          screenDelta:
            after.getBoundingClientRect().top -
            scroller.getBoundingClientRect().top -
            beforeScreen,
          scrollDelta: scroller.scrollTop - beforeTop,
          heightDelta: scroller.scrollHeight - beforeHeight,
          editorCountDelta: editorCount() - beforeEditorIds.length,
          editorSetChanged:
            beforeEditorIds.join('|') !== afterEditorIds.join('|'),
        });
      }

      return samples;
    },
    { frameCount: FRAMES, step: STEP },
  );

  assert.ok(frames.length >= 60, `the journal ended before the gesture could be measured (${frames.length} frames)`);
  assert.ok(
    frames.some((frame) => frame.heightDelta !== 0),
    'the stream height never changed, so no editor/reading swap happened',
  );
  assert.ok(
    frames.some((frame) => frame.editorSetChanged || frame.editorCountDelta !== 0),
    'no editor mounted or released during the gesture',
  );

  const bad = frames.filter(
    (frame) => Math.abs(frame.screenDelta - STEP) > VISIBLE_TOLERANCE,
  );
  assert.deepEqual(
    bad,
    [],
    `the record under the reading line jumped: ${JSON.stringify(bad.slice(0, 5))}`,
  );

  const minimum = Math.min(...frames.map((frame) => frame.screenDelta));
  const maximum = Math.max(...frames.map((frame) => frame.screenDelta));
  console.log(
    `✓ journal scroll: ${frames.length} frames, ${frames.filter((frame) => frame.heightDelta !== 0).length} stream-height changes, ${frames.filter((frame) => frame.editorSetChanged || frame.editorCountDelta !== 0).length} editor changes; screen movement ${minimum.toFixed(2)}–${maximum.toFixed(2)}px for an ${STEP}px step`,
  );
} finally {
  await browser.close();
}
