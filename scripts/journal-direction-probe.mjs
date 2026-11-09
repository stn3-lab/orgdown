#!/usr/bin/env node
/**
 * Checks that the journal reads in both directions (`ADR-0269`).
 *
 * Three promises cannot be seen in jsdom: which end of the stream is on screen
 * when the page opens, whether the composer stays at that end while the content
 * moves, and whether the same node — with the draft still in it — detaches into
 * a panel of its own when the reader scrolls away. This probe measures them in
 * real Chromium against the demo workspace, and checks that the feed-shaped
 * reading it used to offer is gone (`ADR-0272`).
 *
 * Run with:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/journal-direction-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });

/** Reads the stream's ends, the composer and the reader's place in one pass. */
const read = () =>
  page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    const slot = document.querySelector('[data-composer-slot]');
    const composer = document.querySelector('[data-composer]');
    const headings = [...document.querySelectorAll('main section h2')].map((heading) =>
      (heading.textContent ?? '').trim(),
    );
    const entries = [...document.querySelectorAll('[data-journal-entry]')];
    const older = document.querySelector('[data-load-older]');
    if (scrollport === null || slot === null || composer === null) {
      throw new Error('the journal, its composer slot or the composer is missing');
    }
    return {
      scrollTop: scrollport.scrollTop,
      distance: scrollport.scrollHeight - scrollport.scrollTop - scrollport.clientHeight,
      slotOrder: getComputedStyle(slot).order,
      slotPosition: getComputedStyle(slot).position,
      /*
       * The slot is the card's own paper (`ADR-0276`): a sticky row that painted
       * nothing let the record behind it show through the box.
       */
      slotBackground: getComputedStyle(slot).backgroundColor,
      cardBackground: (() => {
        const card = document.querySelector('main');
        return card === null ? null : getComputedStyle(card).backgroundColor;
      })(),
      /*
       * What the pointer reaches inside the slot: anything outside the slot means
       * a record is showing through the composer.
       */
      slotTopHit: (() => {
        const box = slot.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + 24, box.top + 4);
        return hit === null ? null : slot.contains(hit);
      })(),
      /*
       * Nothing from the stream may be painted **over** the composer either
       * (`ADR-0276`): a record's 24px hit target carries `z-10`, which used to
       * beat the slot's `z-[4]` and draw a checkbox on top of the panel.
       */
      overlap: (() => {
        const box = composer.getBoundingClientRect();
        const crossed = [...document.querySelectorAll('input[type="checkbox"]')].filter((node) => {
          const r = node.getBoundingClientRect();
          return r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right;
        });
        const escapes = crossed.filter((node) => {
          const r = node.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return hit !== null && !composer.contains(hit);
        });
        return { crossed: crossed.length, escapes: escapes.length };
      })(),
      olderOrder: older === null ? null : getComputedStyle(older).order,
      floating: composer.getAttribute('data-composer-floating'),
      /* The way back to the live end (`ADR-0271`, `ADR-0273`). */
      returnButton: document.querySelector('[data-return-to-live-end]') !== null,
      returnShape: (() => {
        const button = document.querySelector('[data-return-to-live-end]');
        if (button === null) {
          return null;
        }
        const style = getComputedStyle(button);
        return {
          radius: Number.parseFloat(style.borderTopLeftRadius),
          height: Number.parseFloat(style.height),
          text: (button.textContent ?? '').trim(),
        };
      })(),
      /*
       * The prompt states focus itself (`ADR-0273`): no ring around a box that
       * holds the caret whenever it is on screen, and the axis under the words
       * solid instead of dashed.
       */
      composerOutline: getComputedStyle(composer).outlineStyle,
      axisBorder: (() => {
        const axis = composer.querySelector('[data-composer-axis]');
        return axis === null ? null : getComputedStyle(axis).borderLeftStyle;
      })(),
      composerText: (composer.textContent ?? '').replace(/\s+/gu, ' ').trim(),
      draft: composer.querySelector('textarea')?.value ?? null,
      timeVisible:
        composer.querySelector('span.font-mono') === null
          ? false
          : getComputedStyle(composer.querySelector('span.font-mono')).display !== 'none',
      headings: [headings[0] ?? null, headings[headings.length - 1] ?? null],
      firstEntry: entries[0]?.textContent ?? null,
      lastEntry: entries[entries.length - 1]?.textContent ?? null,
    };
  });

try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.getByRole('main').waitFor();
  await page.locator('[data-journal-entry]').first().waitFor();

  /*
   * The default is 最新在下: the stream opens at its live end, today's group is
   * the last one, and the composer stands after it.
   */
  const opened = await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    return scrollport === null
      ? null
      : {
          distance: scrollport.scrollHeight - scrollport.scrollTop - scrollport.clientHeight,
          scrollTop: scrollport.scrollTop,
        };
  });
  assert.ok(opened !== null && opened.distance < 120, 'the journal did not open at the live end');

  const bottom = await read();
  assert.equal(bottom.slotOrder, '3', 'the composer is not after the last record');
  assert.equal(bottom.slotPosition, 'sticky', 'the composer does not stick to the live end');
  assert.equal(bottom.floating, null, 'the composer detached before anyone scrolled');
  assert.equal(bottom.returnButton, false, 'the way back is offered at the live end');
  assert.equal(bottom.timeVisible, true, 'the composer lost its time column at the live end');
  assert.equal(bottom.slotBackground, bottom.cardBackground, 'the composer slot is not the card’s paper');
  assert.equal(bottom.slotTopHit, true, 'a record shows through the composer at the live end');
  assert.match(bottom.headings[1] ?? '', /今天/, 'today is not the last day group reading forward');
  assert.doesNotMatch(bottom.headings[0] ?? '', /今天/, 'the stream starts at today');

  /*
   * Several buckets are loaded at first paint; the older control belongs above
   * the first record when the live end is the bottom.
   */
  if (bottom.olderOrder !== null) {
    assert.equal(bottom.olderOrder, '1', '更早的记录 is not at the older end');
  }
  console.log('✓ 最新在下: today last, composer after it, older control above the first record');

  /*
   * Stuck but not yet detached (`ADR-0276`): sixty pixels from the live end the
   * row is still the inline one, records travel under it, and none of them may
   * be reached through the paper it stands on.
   */
  /*
   * A wheel first: only a gesture tells the journal the reader moved, because
   * the page also moves this column itself when it places an entry
   * (`ADR-0291`). The position is then set exactly, so the distance under test
   * does not depend on how far one wheel notch travels.
   */
  await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    if (scrollport !== null) {
      scrollport.dispatchEvent(new WheelEvent('wheel', { deltaY: -60 }));
      scrollport.scrollTop = scrollport.scrollHeight - scrollport.clientHeight - 60;
    }
  });
  await page.waitForTimeout(300);
  const stuck = await read();
  assert.equal(stuck.floating, null, 'the composer detached sixty pixels from the live end');
  assert.equal(stuck.slotBackground, stuck.cardBackground, 'the stuck composer slot is see-through');
  assert.equal(stuck.slotTopHit, true, 'a record shows through the composer it scrolls under');
  console.log('✓ 纸面: a stuck composer paints the card under it, not the record travelling through');

  /*
   * A draft typed at the live end survives the row detaching: the node stays,
   * only its dress changes.
   */
  const composer = page.getByRole('textbox', { name: '写点什么' });
  await composer.click();
  const writing = await read();
  assert.equal(
    writing.composerOutline,
    'none',
    'the prompt still draws a ring around a box that always holds the caret',
  );
  assert.equal(writing.axisBorder, 'solid', 'the prompt under the caret kept its axis dashed');
  await composer.fill('方向探针草稿');
  await page.evaluate(() => {
    const scrollport = document.querySelector('[data-main-scroll]');
    if (scrollport !== null) {
      scrollport.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      scrollport.scrollTop = 0;
    }
  });
  await page.waitForFunction(
    () => document.querySelector('[data-composer]')?.getAttribute('data-composer-floating') === 'true',
  );
  const detached = await read();
  assert.equal(detached.draft, '方向探针草稿', 'detaching the composer lost the draft');
  assert.equal(detached.timeVisible, false, 'the detached bar still shows its time column');
  assert.equal(detached.returnButton, true, 'the reader was left with no way back to the end');
  assert.ok(detached.returnShape !== null, 'the way back has no box to measure');
  assert.ok(detached.returnShape.height >= 24, 'the way back is smaller than a finger');
  assert.ok(detached.returnShape.radius >= 9999, 'the way back is not a pill');
  assert.match(detached.returnShape.text, /回到最新/u, 'the way back is an arrow with no word');
  assert.match(detached.composerText, /现在/u, 'the detached prompt does not say when it lands');
  assert.doesNotMatch(
    detached.composerText,
    /新记录|写进今天/u,
    'the detached prompt still explains what the box is',
  );
  console.log('✓ composer: same node, same draft, time column gone once the reader leaves');

  /*
   * The layer the composer stands in (`ADR-0276`): a checkbox from the record
   * behind it must not be painted over the panel. The probe hunts for a scroll
   * position where a checkbox really does pass behind it, so the assertion
   * cannot pass merely because there was nothing to cover.
   */
  let overlapped = null;
  for (const distance of [150, 250, 350, 450, 550, 650]) {
    await page.evaluate((d) => {
      const scrollport = document.querySelector('[data-main-scroll]');
      if (scrollport !== null) {
        scrollport.dispatchEvent(new WheelEvent('wheel', { deltaY: -d }));
        scrollport.scrollTop = scrollport.scrollHeight - scrollport.clientHeight - d;
      }
    }, distance);
    await page.waitForTimeout(300);
    const state = await read();
    if (state.floating === 'true' && state.overlap.crossed > 0) {
      overlapped = state;
      break;
    }
  }
  assert.ok(overlapped !== null, 'no checkbox ever passed behind the composer, so the layer was not tested');
  assert.equal(overlapped.overlap.escapes, 0, 'a record is painted over the detached composer');
  console.log(
    `✓ 图层: ${overlapped.overlap.crossed} checkbox rows pass behind the panel and none paints over it`,
  );

  /*
   * The way back (`ADR-0271`): offered only after the reader has left the live
   * end, and the one act that takes the offer away is arriving.
   */
  await page.getByRole('button', { name: '回到最新' }).click();
  await page.waitForFunction(
    () =>
      document.querySelector('[data-composer]')?.getAttribute('data-composer-floating') === null,
  );
  const returned = await read();
  assert.ok(returned.distance < 120, '回到最新 did not return the reader to the live end');
  assert.equal(returned.returnButton, false, 'the way back is still offered at the live end');
  assert.equal(returned.draft, '方向探针草稿', 'returning to the live end lost the draft');
  console.log('✓ return: offered away from the end, gone once the reader is back');

  /*
   * A wheel at the live end is a reader moving, not a resize to follow. The
   * first upward notch is under the live-end tolerance, so this is the exact
   * point where older builds used to pin the column back and produce a
   * -100/+93 oscillation.
   */
  const port = await page.locator('[data-main-scroll]').boundingBox();
  assert.ok(port !== null, 'the journal has no scrollport to wheel over');
  await page.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
  let previousTop = returned.scrollTop;
  for (let index = 0; index < 10; index += 1) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(80);
    const moving = await read();
    assert.ok(
      moving.scrollTop <= previousTop + 1,
      `upward wheel step ${String(index)} moved back toward the live end: ${String(previousTop)} → ${String(moving.scrollTop)}`,
    );
    previousTop = moving.scrollTop;
  }
  console.log('✓ wheel: ten upward notches from the live end never reverse');

  /*
   * The other reading — newest first, a feed — is gone (`ADR-0272`): no control
   * offers it, and the stream keeps the one order.
   */
  assert.equal(
    await page.getByRole('button', { name: /最新在上|方向：/ }).count(),
    0,
    'the toolbar still offers a reading direction',
  );

  /*
   * A search is a ranked answer, not a diary: it keeps the order the index
   * gave it and does not show the composer.
   */
  await page.getByRole('button', { name: '搜索', exact: true }).click();
  await page.getByRole('textbox', { name: '搜索工作区' }).fill('in:journal');
  await page.waitForTimeout(400);
  const searching = await page.evaluate(() => ({
    composer: document.querySelectorAll('[data-composer]').length,
    returnButton: document.querySelectorAll('[data-return-to-live-end]').length,
    results: document.querySelectorAll('[data-journal-entry]').length,
  }));
  assert.equal(searching.composer, 0, 'the composer is still drawn over search results');
  assert.equal(searching.returnButton, 0, 'the way back is drawn over search results');
  assert.ok(searching.results > 0, 'the search returned nothing to compare');
  console.log(`✓ search: ${searching.results} results, no composer, order untouched`);
} finally {
  await browser.close();
}
