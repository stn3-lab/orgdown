#!/usr/bin/env node
/**
 * Measure the prototype at the widths where its layout changes.
 *
 * The probe records rail mode, context visibility, prose measure and overflow
 * for the three working surfaces. It writes `.generated/reports/size-probe.json`.
 */

import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import { openPage } from '../../../../scripts/lib/browser.mjs';

const prototypeRoot = join(fileURLToPath(import.meta.url), '..', '..');
const reportRoot = join(prototypeRoot, '.generated', 'reports');
await mkdir(reportRoot, { recursive: true });
const appUrl = pathToFileURL(join(prototypeRoot, 'app.html')).href;

const widths = [1440, 1280, 1160, 1100, 1024, 900, 760, 600];
const routes = [
  ['record', '#/record'],
  ['doc', '#/doc/limited-energy'],
  ['review', '#/review/time'],
];
const results = [];
const failures = [];

const measure = async (page, label) => page.evaluate((name) => {
  const rect = (selector) => {
    const element = document.querySelector(selector);
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width), height: Math.round(box.height) };
  };
  const style = (selector) => {
    const element = document.querySelector(selector);
    return element ? getComputedStyle(element) : null;
  };
  const rail = style('.rail');
  const railBox = rect('.rail');
  const context = style('.record-context, .docs-margin, .tasks-margin, .reference-rail');
  const mobileNav = style('.mobile-nav');
  const menuButton = style('.mobile-menu');
  const prose = document.querySelector('.doc-article p, .record-stream .moment-body, .review-screen');
  const heading = document.querySelector('#screenRoot h1');
  const lineHeight = heading ? Number.parseFloat(getComputedStyle(heading).lineHeight) : 0;
  return {
    label: name,
    viewport: window.innerWidth,
    documentOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    bodyOverflow: document.body.scrollWidth > window.innerWidth + 1,
    root: rect('#screenRoot'),
    rail: {
      box: railBox,
      pinned: Boolean(railBox && railBox.left >= 0 && railBox.right > 0),
      display: rail?.display ?? null,
      transform: rail?.transform ?? null,
    },
    context: context ? { display: context.display, width: rect('.record-context, .docs-margin, .tasks-margin, .reference-rail')?.width } : null,
    mobileNav: mobileNav ? { display: mobileNav.display, box: rect('.mobile-nav') } : null,
    menuButton: menuButton ? { display: menuButton.display } : null,
    proseWidth: prose ? Math.round(prose.getBoundingClientRect().width) : null,
    headingLines: heading && lineHeight ? Math.round(heading.getBoundingClientRect().height / lineHeight) : null,
    actionSheet: rect('#mobileActions'),
  };
}, label);

for (const width of widths) {
  const { browser, page } = await openPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => {
    localStorage.setItem('orgdown.prototype.settings.v1', JSON.stringify({
      onboarded: true,
      workspacePath: '~/org_bkup',
      startup: 'record',
      direction: 'bottom',
      appearance: 'light',
      agent: true,
      lastDoc: 'limited-energy',
      openDocs: ['limited-energy'],
    }));
  });
  await page.goto(appUrl);
  await page.waitForTimeout(220);
  for (const [label, hash] of routes) {
    await page.evaluate((next) => window.OrgDownPrototype.navigate(next), hash);
    await page.waitForTimeout(180);
    const data = await measure(page, label);
    data.width = width;
    results.push(data);
    const key = `${width} ${label}`;
    if (data.documentOverflow || data.bodyOverflow) failures.push(`${key}: horizontal overflow`);
    if (width <= 900) {
      if (data.rail.pinned) failures.push(`${key}: rail should be a drawer`);
      if (!data.menuButton || data.menuButton.display === 'none') failures.push(`${key}: rail menu button missing`);
    } else {
      if (!data.rail.pinned) failures.push(`${key}: rail should be pinned`);
    }
    if (width <= 760 && (!data.mobileNav || data.mobileNav.display === 'none')) {
      failures.push(`${key}: mobile navigation missing`);
    }
    if (label === 'record' && width <= 1100 && data.context && data.context.display !== 'none') {
      failures.push(`${key}: context should be hidden`);
    }
    if (label === 'doc' && data.proseWidth !== null && data.proseWidth > 720) {
      failures.push(`${key}: prose wider than 720px`);
    }
  }
  await browser.close();
}

const report = {
  generatedAt: new Date().toISOString(),
  widths,
  status: failures.length === 0 ? 'pass' : 'fail',
  failures,
  results,
};
await writeFile(join(reportRoot, 'size-probe.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.failures));
if (failures.length) process.exit(1);
console.log(`PASS ${results.length} measurements`);
