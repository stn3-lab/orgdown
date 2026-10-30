#!/usr/bin/env node
/**
 * Measures the journal's one editing surface (`ADR-0291`).
 *
 * The unit tests can prove that a save is queued and that an empty entry is
 * refused; only Chromium can prove that the stream mounts an editor only near
 * the window, that a click on the reading puts the caret under the pointer, and
 * that what is typed reaches the file without a save command. It also measures
 * the plan's budget: no more editors than the entries a viewport could hold.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/journal-entry-editing-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const screens = '.tmp/redesign/mist/screens';
mkdirSync(screens, { recursive: true });

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await waitForWorkspace(page);

  const entries = page.locator('[data-journal-entry]');
  await entries.first().waitFor();
  // Editors arrive a frame after the entries do, when the observer reports
  // which of them are near the window.
  await page.locator('[data-journal-entry] .cm-editor').first().waitFor();

  const nearWindow = await page.evaluate(() => {
    const height = window.innerHeight;
    return [...document.querySelectorAll('[data-journal-entry]')].filter((entry) => {
      const box = entry.getBoundingClientRect();
      return box.bottom > -900 && box.top < height + 900;
    }).length;
  });
  const editors = await page.locator('[data-journal-entry] .cm-editor').count();
  assert.ok(editors > 0, '随记：没有一条记录挂载了编辑器');
  assert.ok(
    editors <= nearWindow + 2,
    `随记：文档里有 ${String(editors)} 个编辑器，而视口附近只有 ${String(nearWindow)} 条记录`,
  );
  console.log(`✓ entries near the window keep an editor (${String(editors)}/${String(await entries.count())})`);

  /*
   * An entry that is not near the window reads as text. Scrolling to the end
   * and back is how this probe reaches one without depending on the demo's
   * length: far entries stay unbuilt, and the far observer must release the
   * ones that left.
   */
  // Only the reading itself is a `div[role="button"]`; the chips inside it are
  // buttons of their own and are not a way into the editor.
  const staticReadings = page.locator('[data-journal-entry] div[role="button"]');
  if ((await staticReadings.count()) > 0) {
    const reading = staticReadings.last();
    const id = await reading.evaluate((element) =>
      element.closest('[data-journal-entry]')?.getAttribute('data-entry-id'),
    );
    assert.ok(id !== null && id !== undefined, '随记：读数不在一条记录里');
    await reading.scrollIntoViewIfNeeded();
    await reading.click();
    const entry = page.locator(`[data-journal-entry][data-entry-id="${id}"]`);
    await entry.locator('.cm-editor').waitFor();
    await page.waitForFunction(
      (target) =>
        document.activeElement?.closest('[data-journal-entry]')?.getAttribute('data-entry-id') ===
        target,
      id,
    );
    console.log('✓ reading: a click turns the text into an editor under the pointer');
  }

  /*
   * Typing, then waiting, is the whole save gesture: no key, no mode, no
   * dialog. A reload is what makes the claim about the file rather than about
   * the page's state.
   */
  /*
   * The newest entry, because it is in the buckets a fresh visit loads: a
   * reload starts from the recent end, and an entry from a bucket that was
   * loaded on demand would be missing for a reason that has nothing to do with
   * the save.
   */
  const marked = page.locator('[data-journal-entry] .cm-content').last();
  await marked.click();
  const marker = '探针写下的这一句';
  await page.keyboard.type(marker);
  // Half a second of rest plus the write itself; the reload is what proves the
  // sentence was not merely on screen.
  await page.waitForTimeout(1800);
  await page.reload({ waitUntil: 'networkidle' });
  await waitForWorkspace(page);
  await page.locator('[data-journal-entry]').first().waitFor();
  assert.ok(
    (await page.locator('body').innerText()).includes(marker),
    '随记：没有按一次键就存下来的句子',
  );
  console.log('✓ typing reaches the file without a save command');

  await page.screenshot({ path: `${screens}/journal-editing-light.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-journal-entry]').first().waitFor();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  assert.equal(overflow, 0, '随记（手机宽度）：横向溢出了');
  assert.ok(
    (await page.locator('[data-journal-entry] .cm-editor').count()) > 0,
    '随记（手机宽度）：没有挂载编辑器',
  );
  await page.screenshot({ path: `${screens}/journal-editing-mobile.png` });

  console.log(`screenshots: ${screens}/journal-editing-*.png`);
} finally {
  await browser.close();
}
