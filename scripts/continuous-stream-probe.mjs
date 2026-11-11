#!/usr/bin/env node
/**
 * Checks that the journal and note list read as continuous streams rather than
 * a stack of independent content cards.
 *
 * What a unit test can name but not see is the surface itself: whether the
 * journal's time rail and dashed track exist, whether a row still paints a
 * rounded fill or shadow, and whether the default note list is a sequence of
 * separated rows. This probe measures those surfaces in Chromium in both
 * appearances and at a phone width.
 *
 * Run with the realistic workspace:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/continuous-stream-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { openPage } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const screens = '.tmp/redesign/mist/screens';
mkdirSync(screens, { recursive: true });

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1024 } });
try {
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.locator('[data-entry-surface="stream"]').first().waitFor();

  const ensureDark = async () => {
    if (!(await page.evaluate(() => document.documentElement.classList.contains('dark')))) {
      await page.getByRole('button', { name: '当前为浅色，切换到深色' }).click();
      await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
    }
  };
  const ensureLight = async () => {
    if (await page.evaluate(() => document.documentElement.classList.contains('dark'))) {
      await page.getByRole('button', { name: '当前为深色，切换到浅色' }).click();
      await page.waitForFunction(() => !document.documentElement.classList.contains('dark'));
    }
  };

  await ensureDark();
  await page.waitForTimeout(200);

  const readJournal = () =>
    page.evaluate(() => {
      const row = document.querySelector('[data-entry-surface="stream"]');
      const time = row?.querySelector('[data-entry-time]');
      const track = row?.querySelector('[data-entry-track]');
      if (row === null || time === null || track === null) {
        return null;
      }
      const rowStyle = getComputedStyle(row);
      const timeStyle = getComputedStyle(time);
      const trackStyle = getComputedStyle(track);
      const compactStamp = row.querySelector('time.sm\\:hidden');
      /*
       * The rhythm is one padding and two margins (`ADR-0271`, `ADR-0273`): a
       * row closes 4px below its text and opens on nothing, so the records of
       * one day sit on top of each other; a day stands 32px after the one
       * before, and its chapter header 12px above the first record.
       */
      const section = document.querySelector('main section');
      const dayHeader = section?.querySelector('[data-journal-day-header]') ?? null;
      const headerStyle = dayHeader === null ? null : getComputedStyle(dayHeader);
      return {
        className: row.className,
        radius: rowStyle.borderRadius,
        background: rowStyle.backgroundColor,
        shadow: rowStyle.boxShadow,
        rowPaddingTop: rowStyle.paddingTop,
        trackPaddingBottom: trackStyle.paddingBottom,
        dayMargin: section === null ? null : getComputedStyle(section).marginBottom,
        dayHeaderMargin: headerStyle?.marginBottom ?? null,
        dayHeaderRule: headerStyle?.borderTopWidth ?? null,
        dayHeaderText: dayHeader?.textContent?.replace(/\s+/gu, ' ').trim() ?? '',
        gapCount: document.querySelectorAll('[data-journal-time-gap]').length,
        /*
         * Only a row that is something other than a capture names itself. A
         * plain record wearing "捕获" was a label with nothing in it.
         */
        kinds: [...document.querySelectorAll('[data-entry-kind]')].map((element) =>
          (element.textContent ?? '').trim(),
        ),
        timeDisplay: timeStyle.display,
        timeText: time.textContent?.trim() ?? '',
        timeBorderStyle: timeStyle.borderTopStyle,
        timeBorderWidth: timeStyle.borderTopWidth,
        timeBackground: timeStyle.backgroundColor,
        timeRadius: timeStyle.borderRadius,
        trackBorderStyle: trackStyle.borderLeftStyle,
        trackBorderWidth: trackStyle.borderLeftWidth,
        trackBorders: [
          trackStyle.borderTopWidth,
          trackStyle.borderRightWidth,
          trackStyle.borderBottomWidth,
          trackStyle.borderLeftWidth,
        ],
        trackRadius: trackStyle.borderRadius,
        compactStampDisplay: compactStamp === null ? null : getComputedStyle(compactStamp).display,
        documentScrollWidth: document.documentElement.scrollWidth,
        viewportWidth: innerWidth,
      };
    });

  const journal = await readJournal();
  assert.ok(journal !== null, 'the journal has no stream row');
  assert.doesNotMatch(journal.className, /rounded-card|bg-bg-subtle|shadow-card/);
  assert.equal(journal.radius, '0px', 'the journal row still has card corners');
  assert.equal(journal.background, 'rgba(0, 0, 0, 0)', 'the journal row still paints a card fill');
  assert.equal(journal.shadow, 'none', 'the journal row still lifts itself like a card');
  assert.notEqual(journal.timeDisplay, 'none', 'the desktop time rail is missing');
  assert.match(journal.timeText, /^\d{2}:\d{2}$/);
  assert.equal(journal.timeBorderWidth, '0px', 'the time rail still draws a capsule');
  assert.equal(journal.timeBackground, 'rgba(0, 0, 0, 0)', 'the time rail paints a fill');
  assert.equal(journal.timeRadius, '0px', 'the time rail still has capsule corners');
  assert.equal(journal.trackBorderStyle, 'dashed', 'the stream track is not dashed');
  assert.equal(journal.trackBorderWidth, '1px');
  assert.equal(journal.compactStampDisplay, 'none', 'the phone timestamp is drawing on desktop');
  assert.equal(journal.rowPaddingTop, '0px', 'a record opens with air of its own');
  assert.equal(
    journal.trackPaddingBottom,
    '4px',
    'records of the same day stand further apart than lines of one record',
  );
  assert.equal(journal.dayMargin, '32px', 'day chapters do not have their own pause');
  assert.equal(journal.dayHeaderMargin, '12px', 'a day chapter is not sitting on its first record');
  assert.equal(journal.dayHeaderRule, '1px', 'a day chapter has no opening rule');
  assert.match(journal.dayHeaderText, /\d+ 条 · \d{2}:\d{2}/u);
  assert.equal(journal.gapCount, 0, 'a duration row still separates records of one day');
  assert.ok(
    !journal.kinds.includes('捕获'),
    'a plain capture still labels itself with the one word every row shares',
  );
  assert.ok(
    journal.kinds.every((kind) => kind === '读到这里' || kind === '下一步'),
    `a record named itself with something the journal does not distinguish: ${journal.kinds.join(', ')}`,
  );
  assert.equal(journal.documentScrollWidth, journal.viewportWidth, 'the journal scrolls sideways');
  await page.screenshot({ path: `${screens}/stream-timeline-dark.png` });
  console.log(
    `✓ journal dark: bare time rail, ${journal.gapCount} quiet gap(s), day chapter (${journal.dayHeaderText}) and dashed track ${journal.trackBorders.join('/')}`,
  );

  await page.goto(`${base}/notes`, { waitUntil: 'networkidle' });
  const noteRows = page.locator('[data-note-surface="list"]');
  await noteRows.first().waitFor();
  const notes = await noteRows.first().evaluate((row) => {
    const style = getComputedStyle(row);
    const item = row.closest('li');
    const itemStyle = item === null ? null : getComputedStyle(item);
    return {
      className: row.className,
      count: document.querySelectorAll('[data-note-surface="list"]').length,
      radius: style.borderRadius,
      background: style.backgroundColor,
      shadow: style.boxShadow,
      separator: itemStyle?.borderBottomStyle ?? null,
      separatorWidth: itemStyle?.borderBottomWidth ?? null,
    };
  });
  assert.ok(notes.count >= 2, 'the demo note list is too short to judge its rhythm');
  assert.doesNotMatch(notes.className, /rounded-card|bg-bg-subtle|shadow-card/);
  assert.equal(notes.radius, '0px', 'a note row still has card corners');
  assert.equal(notes.background, 'rgba(0, 0, 0, 0)', 'a note row still paints a card fill');
  assert.equal(notes.shadow, 'none', 'a note row still lifts itself like a card');
  assert.equal(notes.separator, 'solid', 'the note rows have no separator');
  assert.equal(notes.separatorWidth, '1px');
  await page.screenshot({ path: `${screens}/stream-notes-dark.png` });
  console.log(`✓ notes dark: ${notes.count} continuous rows separated by one fine line`);

  await ensureLight();
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.locator('[data-entry-surface="stream"]').first().waitFor();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${screens}/stream-timeline-light.png` });
  await page.goto(`${base}/notes`, { waitUntil: 'networkidle' });
  await page.locator('[data-note-surface="list"]').first().waitFor();
  await page.screenshot({ path: `${screens}/stream-notes-light.png` });
  console.log('✓ notes light: the same stream in the light appearance');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/timeline`, { waitUntil: 'networkidle' });
  await page.locator('[data-entry-surface="stream"]').first().waitFor();
  const mobile = await page.evaluate(() => {
    const row = document.querySelector('[data-entry-surface="stream"]');
    const time = row?.querySelector('[data-entry-time]');
    const compactStamp = row?.querySelector('time.sm\\:hidden');
    const track = row?.querySelector('[data-entry-track]');
    return {
      timeDisplay: time === null ? null : getComputedStyle(time).display,
      stampDisplay: compactStamp === null ? null : getComputedStyle(compactStamp).display,
      stampText: compactStamp?.textContent?.trim() ?? '',
      trackVisible: track === null ? null : getComputedStyle(track).borderLeftWidth,
      documentScrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    };
  });
  assert.equal(mobile.timeDisplay, 'none', 'the desktop time rail takes phone width');
  assert.equal(mobile.stampDisplay, 'block', 'the phone lost its full timestamp');
  assert.match(mobile.stampText, /^\d{4}年\d{1,2}月\d{1,2}日/);
  assert.equal(mobile.trackVisible, '1px', 'the mobile stream lost its track');
  assert.equal(mobile.documentScrollWidth, mobile.viewportWidth, 'the mobile stream scrolls sideways');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${screens}/stream-timeline-mobile.png` });

  await page.goto(`${base}/notes`, { waitUntil: 'networkidle' });
  await page.locator('[data-note-surface="list"]').first().waitFor();
  const mobileNotes = await page.evaluate(() => ({
    listRows: document.querySelectorAll('[data-note-surface="list"]').length,
    documentScrollWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
  }));
  assert.ok(mobileNotes.listRows > 0, 'the phone lost the continuous note list');
  assert.equal(
    mobileNotes.documentScrollWidth,
    mobileNotes.viewportWidth,
    'the mobile note list scrolls sideways',
  );
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${screens}/stream-notes-mobile.png` });
  console.log('✓ mobile: compact journal and note rows, full timestamp, no horizontal overflow');
  console.log(`screenshots: ${screens}/stream-*.png`);
} finally {
  await browser.close();
}
