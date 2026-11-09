#!/usr/bin/env node
/**
 * Checks titles, page columns and the document's evidence margin.
 *
 * A working destination is named by the rail, so its `h1` is accessibility-only
 * (`ADR-0316`). A welcome surface keeps a visible title, and an open document
 * keeps its content title. A document has exactly one
 * right-hand evidence margin, while its outline travels in the left rail
 * (`ADR-0325`). The evidence margin disappears when its own available content
 * width can no longer hold the reading measure and the margin together.
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/page-alignment-probe.mjs --seed demo
 * ```
 */

import assert from 'node:assert/strict';
import { openPage, waitForWorkspace } from './lib/browser.mjs';

const base = process.env.ORG_BASE;
if (base === undefined) {
  throw new Error('Run this probe through scripts/ui-probe.mjs.');
}

const noteRoute = `/notes/${encodeURIComponent('技术调研')}`;
const ROUTES = [
  { name: 'welcome', route: '/welcome', display: true, primary: 'h1', shell: false },
  { name: 'journal', route: '/timeline', primary: '[data-journal-entry] .cm-line' },
  { name: 'notes', route: '/notes', primary: '@column' },
  { name: 'note', route: noteRoute, primary: '.cm-line', document: true, sidebar: true },
  { name: 'tasks', route: '/tasks', primary: '[data-task-title]' },
  { name: 'insight', route: '/insight', primary: '@column' },
  { name: 'settings', route: '/settings', primary: '@column' },
];
const VIEWPORTS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'compact', width: 1024, height: 768 },
  { name: 'mac', width: 1180, height: 820 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'wide', width: 1800, height: 1000 },
];
const TOLERANCE = 2;

/**
 * Measures one route's headings, columns and document sidebar.
 *
 * @param primarySelector - The route's first substantive content, or `@column`.
 */
const measure = (primarySelector) =>
  page.evaluate((selector) => {
    const box = (element) => {
      if (element === null) {
        return null;
      }
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        left: rect.left,
        right: rect.right,
        display: style.display,
      };
    };
    const visible = (element, measured = box(element)) =>
      element !== null &&
      measured !== null &&
      measured.display !== 'none' &&
      measured.width > 1 &&
      measured.height > 1;
    const textLeft = (element) => {
      if (element === null) {
        return null;
      }
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().left;
    };
    const headings = [...document.querySelectorAll('h1')];
    const heading = headings[0] ?? null;
    const main = document.querySelector('main');
    const scrollport = document.querySelector('[data-main-scroll]');
    const body =
      document.querySelector('[data-page-body]') ??
      document.querySelector(
        '[data-page-column]:not([data-page-toolbar-content]):not([data-page-toolbar])',
      );
    const reading = document.querySelector('[data-page-reading-column]');
    const toolbar = document.querySelector('[data-page-toolbar-content]');
    const title = document.querySelector('[data-document-title]');
    const sidebar = document.querySelector('[data-document-sidebar]');
    const outline = sidebar?.querySelector('[data-document-outline]') ?? null;
    const material = sidebar?.querySelector('[data-material-margin]') ?? null;
    const railOutline = document.querySelector('[data-note-outline-rail]');
    const primary =
      selector === '@column'
        ? reading ??
          document.querySelector('[data-page-body-content]') ??
          body
        : document.querySelector(selector);
    const mainBox = box(main);
    const columnBox = box(body);
    const style = document.documentElement;
    const measureValue = getComputedStyle(style).getPropertyValue('--app-page-measure').trim();
    const expectedMeasure = measureValue.endsWith('rem')
      ? Number.parseFloat(measureValue) * Number.parseFloat(getComputedStyle(style).fontSize)
      : Number.parseFloat(measureValue);
    const length = (name, fallback) => {
      const raw = getComputedStyle(style).getPropertyValue(name).trim();
      const parsed = Number.parseFloat(raw);
      if (!Number.isFinite(parsed)) {
        return fallback;
      }
      if (raw.endsWith('rem')) {
        return parsed * Number.parseFloat(getComputedStyle(style).fontSize);
      }
      if (raw.endsWith('em')) {
        return parsed * Number.parseFloat(getComputedStyle(document.body).fontSize);
      }
      return parsed;
    };
    const requiredMargin =
      expectedMeasure +
      length('--app-context-width', 288) +
      length('--app-document-margin-gap', 32) +
      length('--app-page-gutter', 24) * 2;
    const mainScroll = box(scrollport);

    return {
      path: location.pathname + location.search,
      headingCount: headings.length,
      headingText: heading?.textContent?.replace(/\s+/gu, ' ').trim() ?? '',
      headingHidden:
        heading === null ||
        heading.classList.contains('sr-only') ||
        heading.getBoundingClientRect().width <= 1 ||
        heading.getBoundingClientRect().height <= 1,
      headingInChrome:
        heading?.closest('[data-page-toolbar], [data-app-topbar], [data-document-tabs]') !==
        null,
      headingLeft: textLeft(heading),
      titleVisible: visible(title),
      titleLeft: textLeft(title),
      primaryVisible: visible(primary),
      primaryLeft:
        primary === null
          ? null
          : primary.matches('[data-page-reading-column], [data-page-body-content]')
            ? box(primary)?.left ?? null
            : textLeft(primary),
      main: mainBox,
      mainScroll,
      requiredMargin,
      column: columnBox,
      reading: box(reading),
      toolbar: box(toolbar),
      expectedMeasure,
      sidebarVisible: visible(sidebar),
      sidebar: box(sidebar),
      sidebarMode: sidebar?.getAttribute('data-document-sidebar-mode') ?? null,
      outlineVisible: visible(outline),
      materialVisible: visible(material),
      railOutlineVisible: visible(railOutline),
      sidebarCount: document.querySelectorAll('[data-document-sidebar]').length,
      documentMarginCount: document.querySelectorAll('[data-document-margin]').length,
      documentTabCount: document.querySelectorAll('[role="tab"]').length,
      hasPageToolbar: document.querySelector('[data-page-toolbar]') !== null,
      materialButtonVisible: [...document.querySelectorAll('button')].some(
        (button) =>
          button.textContent?.trim() === '材料' &&
          button.getBoundingClientRect().width > 1 &&
          button.getBoundingClientRect().height > 1,
      ),
      horizontalOverflow:
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  }, primarySelector);

const { browser, page } = await openPage({
  viewport: { width: VIEWPORTS[0].width, height: VIEWPORTS[0].height },
});

try {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const route of ROUTES) {
      await page.goto(`${base}${route.route}`, { waitUntil: 'domcontentloaded' });
      if (route.display !== true) {
        await waitForWorkspace(page);
      }
      await page.getByRole('main').waitFor({ timeout: 15_000 });
      await page.waitForTimeout(350);
      const result = await measure(route.primary);

      assert.equal(
        result.headingCount,
        1,
        `${viewport.name} ${route.name}: expected one h1, found ${result.headingCount}`,
      );
      assert.equal(
        result.headingInChrome,
        false,
        `${viewport.name} ${route.name}: the title is repeated in sticky chrome`,
      );
      if (route.shell !== false) {
        assert.notEqual(
          result.column,
          null,
          `${viewport.name} ${route.name}: the page has no working column`,
        );
      }
      assert.notEqual(
        result.primaryLeft,
        null,
        `${viewport.name} ${route.name}: the primary content is not measurable`,
      );
      assert.equal(
        result.horizontalOverflow,
        false,
        `${viewport.name} ${route.name}: the window scrolls sideways`,
      );

      if (route.display === true) {
        assert.equal(
          result.headingHidden,
          false,
          `${viewport.name} ${route.name}: the display title is not visible`,
        );
      } else if (route.document === true) {
        assert.equal(
          result.headingHidden,
          false,
          `${viewport.name} ${route.name}: the document title is not visible`,
        );
        assert.equal(
          result.titleVisible,
          true,
          `${viewport.name} ${route.name}: no visible document title`,
        );
        assert.equal(
          result.hasPageToolbar,
          false,
          `${viewport.name} ${route.name}: the document gained a command strip`,
        );
        assert.ok(
          result.titleLeft !== null &&
            result.titleLeft >= (result.main?.left ?? 0) - TOLERANCE &&
            result.titleLeft <= (result.main?.right ?? innerWidth) + TOLERANCE,
          `${viewport.name} ${route.name}: the document title left the work card`,
        );
      } else {
        assert.equal(
          result.headingHidden,
          true,
          `${viewport.name} ${route.name}: the rail destination is repeated as visible content`,
        );
      }

      if (route.shell !== false && result.toolbar !== null && result.column !== null) {
        assert.ok(
          Math.abs(result.toolbar.left - result.column.left) <= TOLERANCE,
          `${viewport.name} ${route.name}: toolbar and body do not share a left edge`,
        );
        assert.ok(
          Math.abs(result.toolbar.width - result.column.width) <= TOLERANCE,
          `${viewport.name} ${route.name}: toolbar and body do not share a width`,
        );
      }

      if (route.sidebar === true) {
        assert.ok(
          result.mainScroll !== null,
          `${viewport.name} note: the content scrollport is missing`,
        );
        const marginFits = result.mainScroll.width >= result.requiredMargin;
        assert.equal(
          result.sidebarCount,
          marginFits ? 1 : 0,
          `${viewport.name} note: the evidence margin presence does not follow content width`,
        );
        assert.equal(
          result.documentMarginCount,
          marginFits ? 1 : 0,
          `${viewport.name} note: the margin host does not follow content width`,
        );
        if (marginFits) {
          assert.equal(
            result.sidebarMode,
            'evidence',
            `${viewport.name} note: the document margin is not the evidence stream`,
          );
        }
        assert.equal(
          result.outlineVisible,
          false,
          `${viewport.name} note: the outline still takes a second margin`,
        );
        assert.equal(
          result.materialVisible,
          marginFits,
          `${viewport.name} note: evidence visibility does not follow content width`,
        );
        assert.equal(
          result.railOutlineVisible,
          viewport.width >= 1024,
          `${viewport.name} note: the rail outline visibility does not follow the desktop rail`,
        );
        assert.equal(
          result.documentTabCount,
          0,
          `${viewport.name} note: the retired document sidebar tabs are still present`,
        );
        assert.equal(
          result.sidebarVisible,
          marginFits,
          `${viewport.name} note: the evidence margin visibility does not follow content width`,
        );
        assert.equal(
          result.materialButtonVisible,
          !marginFits,
          `${viewport.name} note: the material sheet entrance does not mirror the margin`,
        );
      }

      if (route.name === 'note') {
        assert.ok(
          result.reading !== null &&
            result.reading.width <= result.expectedMeasure + TOLERANCE,
          `${viewport.name} note: the reading column exceeds its maximum measure`,
        );
      }

      if (route.name === 'note' && viewport.width === 1800) {
        assert.ok(result.main !== null && result.column !== null);
        const leftMargin = result.column.left - result.main.left;
        const rightMargin = result.main.right - result.column.right;
        assert.ok(
          Math.abs(leftMargin - rightMargin) <= TOLERANCE,
          `${viewport.name} note: the capped page is not centred (${leftMargin.toFixed(
            1,
          )}px / ${rightMargin.toFixed(1)}px)`,
        );
      }

      console.log(
        `✓ ${viewport.name.padEnd(7)} ${route.name.padEnd(8)} ` +
          `${route.document === true ? 'visible document title' : route.display ? 'visible display title' : 'sr-only destination title'}` +
          ` · column ${result.column?.width.toFixed(1)}px`,
      );
    }
  }
} finally {
  await browser.close();
}
