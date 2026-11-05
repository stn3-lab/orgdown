#!/usr/bin/env node
/**
 * Measures the visual rhythm that a component test cannot see.
 *
 * The design system is about where things land as much as which token they
 * name. This probe checks the shared working surfaces at phone, compact and
 * desktop widths: no page may scroll sideways, the welcome action has to be
 * reachable in the first viewport, task rows have to leave their title usable,
 * notes have to get to their first row quickly, and no reminder strip may
 * return while notifications are off (`ADR-0305`).
 *
 * Run with the realistic workspace:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/visual-rhythm-probe.mjs --seed demo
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

const noteRoute = `/notes/${encodeURIComponent('技术调研')}`;
const ROUTES = [
  ['welcome', '/welcome'],
  ['timeline', '/timeline'],
  ['notes', '/notes'],
  ['note', noteRoute],
  ['canvas', `${noteRoute}?view=canvas`],
  ['tasks', '/tasks'],
  ['insight', '/insight'],
  ['settings', '/settings'],
];

const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'compact', width: 1024, height: 768 },
  { name: 'mac', width: 1180, height: 820 },
  { name: 'desktop', width: 1440, height: 900 },
];

/**
 * Notification popups are deliberately absent (`ADR-0305`).
 *
 * @param page - Browser page.
 * @param viewport - Current viewport.
 * @param route - Route being measured.
 */
const assertNoReminderNotice = async (page, viewport, route) => {
  assert.equal(
    await page.locator('aside[aria-label="提醒"]').count(),
    0,
    `${viewport.name} ${route}: a reminder notice is still mounted`,
  );
};

/**
 * Reads horizontal overflow and names the elements that caused it.
 *
 * @returns The document overflow and up to five visible offenders.
 */
const horizontalOverflow = () =>
  document.documentElement.scrollWidth > innerWidth + 1 ||
  document.body.scrollWidth > innerWidth + 1
    ? [...document.querySelectorAll('body *')]
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            rect.width > 0 &&
            (rect.right > innerWidth + 1 || rect.left < -1)
          );
        })
        .slice(0, 5)
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 80)} [${Math.round(rect.left)}..${Math.round(rect.right)}]`;
        })
    : [];

/**
 * Checks that the final visible line clears the fixed compact navigation.
 *
 * The navigation overlaps the scrollport by design. The scrollport therefore
 * owns the clearance; this assertion measures rendered text rather than the
 * padding declaration.
 *
 * @param page - Browser page.
 * @param viewport - Current viewport.
 * @param route - Route being measured.
 * @returns Whether the compact navigation was present and checked.
 */
const assertBottomTextClearsCompactBar = async (page, viewport, route) => {
  const result = await page.evaluate(() => {
    const scroller = document.querySelector('[data-main-scroll]');
    const bar = document.querySelector('nav[aria-label="主要去处"]');
    if (scroller === null || bar === null) {
      return { applies: false, covered: [] };
    }

    const barRect = bar.getBoundingClientRect();
    if (barRect.width <= 1 || barRect.height <= 1) {
      return { applies: false, covered: [] };
    }

    scroller.scrollTop = scroller.scrollHeight;
    const frame = scroller.getBoundingClientRect();
    const covered = [];
    const walker = document.createTreeWalker(scroller, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if ((node.textContent ?? '').trim() === '') {
        continue;
      }
      const parent = node.parentElement;
      if (parent === null) {
        continue;
      }
      const style = getComputedStyle(parent);
      if (style.display === 'none' || style.visibility === 'hidden') {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      const isInsideTheVisibleColumn =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom > frame.top &&
        rect.top < frame.bottom &&
        rect.right > frame.left &&
        rect.left < frame.right;
      if (isInsideTheVisibleColumn && rect.bottom > barRect.top + 1) {
        covered.push((node.textContent ?? '').trim().slice(0, 48));
      }
    }
    return { applies: true, covered: covered.slice(0, 5) };
  });

  if (!result.applies) {
    return false;
  }
  assert.deepEqual(
    result.covered,
    [],
    `${viewport.name} ${route}: the final visible text sits under the compact navigation (${result.covered.join(' · ')})`,
  );
  return true;
};

const { browser, page } = await openPage({
  viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height },
});

try {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const [name, route] of ROUTES) {
      await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('main').waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);

      const offenders = await page.evaluate(horizontalOverflow);
      assert.deepEqual(
        offenders,
        [],
        `${viewport.name} ${route} scrolls sideways: ${offenders.join(' · ')}`,
      );
      await assertBottomTextClearsCompactBar(page, viewport, route);

      await assertNoReminderNotice(page, viewport, route);

      if (name === 'tasks') {
        const rawLinks = await page.locator('main').evaluate((main) => {
          const text = main.innerText;
          return text.includes('[[orgdown://');
        });
        assert.equal(rawLinks, false, `${viewport.name} /tasks: raw Org links are visible as titles`);
      }

      if (name === 'notes') {
        const notesText = await page.locator('main').innerText();
        assert.equal(
          notesText.includes('<2026-'),
          false,
          `${viewport.name} /notes: an excerpt still shows an Org timestamp`,
        );
        assert.equal(
          /^\s*\|/mu.test(notesText),
          false,
          `${viewport.name} /notes: an excerpt still shows a table's source pipes`,
        );
      }

      if (name === 'note') {
        const directive = page.locator('.cm-org-directive').first();
        await directive.waitFor({ timeout: 5000 });
        const [directiveSize, headingSize] = await Promise.all([
          directive.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
          page
            .locator('.cm-org-heading-1')
            .first()
            .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
        ]);
        assert.ok(
          directiveSize <= 14 && directiveSize < headingSize,
          `${viewport.name} /note: directive is ${directiveSize}px beside a ${headingSize}px heading`,
        );
      }

      if (name === 'canvas' && viewport.width >= 1024) {
        const [canvasBox, inspectorBox] = await Promise.all([
          page.locator('[data-cluster-canvas]').boundingBox(),
          page.locator('[data-material-inspector]').boundingBox(),
        ]);
        assert.ok(canvasBox !== null && inspectorBox !== null, `${viewport.name} /canvas: no canvas/inspector boxes`);
        assert.ok(
          canvasBox.x + canvasBox.width <= inspectorBox.x + 1,
          `${viewport.name} /canvas: the inspector covers the pannable canvas`,
        );
      }

      if (viewport.name === 'phone' || viewport.name === 'mac') {
        await page.screenshot({
          path: `${screens}/visual-${name}-${viewport.name}.png`,
          fullPage: false,
        });
      }
    }
  }
  console.log('✓ no route scrolls sideways at 390, 1024, 1180 or 1440px');
  console.log('✓ final visible text clears the compact navigation');
  console.log('✓ no reminder notice is mounted on any route');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/welcome`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('main').waitFor();
  const welcomeAction = page.locator('[data-welcome-first-action] button').first();
  await welcomeAction.waitFor();
  const welcomeBox = await welcomeAction.boundingBox();
  assert.ok(welcomeBox !== null, 'welcome: the first action has no box');
  assert.ok(
    welcomeBox.y >= 0 && welcomeBox.y + welcomeBox.height <= 844,
    `welcome: the first action starts at ${Math.round(welcomeBox.y)}px and is outside the first viewport`,
  );
  console.log(`✓ welcome: the first action is visible at ${Math.round(welcomeBox.y)}px`);

  await page.goto(`${base}/insight`, { waitUntil: 'domcontentloaded' });
  const week = page.getByRole('group', { name: '本周' });
  await week.waitFor();
  const weekCells = await week.locator(':scope > div').evaluateAll((cells) =>
    cells.map((cell) => {
      const rect = cell.getBoundingClientRect();
      const value = cell.querySelector(':scope > p');
      const valueRect = value?.getBoundingClientRect();
      const valueStyle = value === null ? null : getComputedStyle(value);
      return {
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        valueHeight: Math.round(valueRect?.height ?? 0),
        valueLineHeight: Number.parseFloat(valueStyle?.lineHeight ?? '0'),
      };
    }),
  );
  assert.equal(weekCells.length, 3, 'insight: the week should have three cells');
  assert.equal(
    new Set(weekCells.map((cell) => cell.y)).size,
    1,
    `insight: the week's three cells do not share a row (${weekCells.map((cell) => cell.y).join(', ')})`,
  );
  assert.ok(
    weekCells.every((cell) => cell.width >= 90),
    `insight: a week cell is only ${Math.min(...weekCells.map((cell) => cell.width))}px wide`,
  );
  assert.ok(
    weekCells.every((cell) => cell.valueHeight <= cell.valueLineHeight + 1),
    `insight: a week value wraps inside its cell (${weekCells
      .map((cell) => `${cell.valueHeight}/${cell.valueLineHeight}`)
      .join(', ')})`,
  );
  console.log(`✓ insight: three week cells share one row at ${weekCells[0]?.width}px each`);

  await page.goto(`${base}/notes`, { waitUntil: 'domcontentloaded' });
  const firstNote = page.locator('[data-note-surface="list"]').first();
  await firstNote.waitFor();
  const noteBox = await firstNote.boundingBox();
  assert.ok(noteBox !== null, 'notes: the first row has no box');
  assert.ok(
    noteBox.y <= 340,
    `notes: the first row begins at ${Math.round(noteBox.y)}px; filters are still pushing it down`,
  );

  const notesToolbar = await page.locator('[data-page-toolbar]').first().boundingBox();
  const notesBody = await page.locator('[data-page-body]').first().boundingBox();
  assert.ok(notesToolbar !== null && notesBody !== null, 'notes: alignment landmarks are missing');
  assert.ok(
    Math.abs(notesToolbar.x - notesBody.x) <= 1,
    `notes: toolbar starts at ${notesToolbar.x}px but the body starts at ${notesBody.x}px`,
  );
  console.log(`✓ notes: first row at ${Math.round(noteBox.y)}px, body aligned to the toolbar`);

  await page.goto(`${base}/tasks`, { waitUntil: 'domcontentloaded' });
  const taskRow = page.locator('[data-task-surface="row"]').first();
  await taskRow.waitFor();
  const task = await taskRow.evaluate((row) => {
    const title = row.querySelector('[data-task-title]');
    const rowRect = row.getBoundingClientRect();
    const titleRect = title?.getBoundingClientRect();
    return {
      clientWidth: row.clientWidth,
      scrollWidth: row.scrollWidth,
      titleWidth: titleRect?.width ?? 0,
      rowRight: rowRect.right,
      titleRight: titleRect?.right ?? 0,
    };
  });
  assert.ok(
    task.scrollWidth <= task.clientWidth + 1,
    `tasks: row content is ${task.scrollWidth}px wide in a ${task.clientWidth}px row`,
  );
  assert.ok(task.titleWidth >= 120, `tasks: title button is only ${task.titleWidth}px wide`);
  assert.ok(
    task.titleRight <= task.rowRight + 1,
    'tasks: the title is pushed beyond its row by the actions',
  );

  const tasksToolbar = await page.locator('[data-page-toolbar]').first().boundingBox();
  const tasksBody = await page.locator('[data-page-body]').first().boundingBox();
  assert.ok(tasksToolbar !== null && tasksBody !== null, 'tasks: alignment landmarks are missing');
  assert.ok(
    Math.abs(tasksToolbar.x - tasksBody.x) <= 1,
    `tasks: toolbar starts at ${tasksToolbar.x}px but the body starts at ${tasksBody.x}px`,
  );
  console.log(`✓ tasks: row fits and its title keeps ${Math.round(task.titleWidth)}px`);

  await page.goto(`${base}/timeline`, { waitUntil: 'domcontentloaded' });
  const composer = page.locator('[data-composer]').first();
  await composer.waitFor();
  const toolbarActions = await page.locator('[data-topbar-actions]').evaluate((actions) => {
    return [...actions.querySelectorAll('button, a')].filter((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0;
    }).length;
  });
  assert.ok(
    toolbarActions <= 5,
    `timeline: ${toolbarActions} toolbar actions remain visible on a phone`,
  );

  console.log(`✓ timeline: ${toolbarActions} actions remain, no reminder covers the writing surface`);
  console.log(`screenshots: ${screens}/visual-*-phone.png`);
} finally {
  await browser.close();
}
