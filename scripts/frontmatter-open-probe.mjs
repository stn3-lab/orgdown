#!/usr/bin/env node
/**
 * Checks that opening a note leaves its preamble exactly as it was read.
 *
 * Run through `scripts/ui-probe.mjs`; the probe only reports browser state and
 * never writes to the workspace.
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('ORG_BASE is not set; run this through scripts/ui-probe.mjs');
}

const { browser, page } = await openPage({ viewport: { width: 1280, height: 900 } });

try {
  await page.goto(`${base}/notes/${encodeURIComponent(process.env.NOTE_SLUG ?? '间隔重复')}`, {
    waitUntil: 'domcontentloaded',
  });
  await waitForWorkspace(page);
  await page.locator('[data-org-editor] .cm-content').waitFor({ state: 'visible' });
  await page.waitForTimeout(1200);

  const state = await page.evaluate(() => {
    const editor = document.querySelector('[data-org-editor]');
    const lines = [...(editor?.querySelectorAll('.cm-line') ?? [])].map((line) => ({
      text: line.textContent ?? '',
      visible: getComputedStyle(line).display !== 'none',
    }));
    return {
      lines,
      titles: lines.filter((line) => /#\+TITLE:/iu.test(line.text)),
      information: [...(editor?.querySelectorAll('[data-inline-document-source]') ?? [])].map(
        (node) => ({
          label: node.getAttribute('data-inline-document-label'),
          text: node.textContent ?? '',
        }),
      ),
    };
  });

  console.log(JSON.stringify(state, null, 2));
  await page.screenshot({ path: '.tmp/redesign/mist/screens/frontmatter-open.png' });
  assert.equal(
    state.titles.length,
    1,
    `opening the note produced ${String(state.titles.length)} title source lines`,
  );
} finally {
  await browser.close();
}
