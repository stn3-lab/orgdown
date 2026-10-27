#!/usr/bin/env node
/**
 * Render the OrgDown prototype and collect layout evidence.
 *
 * The script drives the static prototype with Playwright. It does not build the
 * product, touch `apps/` or `packages/`, or write into the demo workspace. Every
 * screenshot and report is written under `.generated/`, which is not committed.
 */

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openPage } from '../../../../scripts/lib/browser.mjs';

const prototypeRoot = join(fileURLToPath(import.meta.url), '..', '..');
const generatedRoot = join(prototypeRoot, '.generated');
const screenRoot = join(generatedRoot, 'screens');
const reportRoot = join(generatedRoot, 'reports');
const appUrl = pathToFileURL(join(prototypeRoot, 'app.html')).href;

const settings = {
  onboarded: true,
  workspacePath: '~/org_bkup',
  startup: 'record',
  direction: 'bottom',
  appearance: 'light',
  agent: true,
  lastDoc: 'limited-energy',
  openDocs: ['limited-energy'],
};

const checks = [];
const failures = [];

const check = (name, ok, detail = '') => {
  checks.push({ name, status: ok ? 'pass' : 'fail', detail });
  if (!ok) failures.push(`${name}${detail ? `: ${detail}` : ''}`);
};

const wait = (page, ms = 180) => page.waitForTimeout(ms);

const boot = async (viewport, options = {}) => {
  const session = await openPage({
    viewport,
    hasTouch: options.hasTouch ?? false,
    isMobile: options.isMobile ?? false,
    deviceScaleFactor: options.deviceScaleFactor ?? 1,
  });
  const { browser, page } = session;
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  if (options.fresh) {
    await page.addInitScript(() => localStorage.clear());
  } else {
    await page.addInitScript((payload) => {
      localStorage.setItem('orgdown.prototype.settings.v1', JSON.stringify(payload));
    }, { ...settings, ...(options.settings ?? {}) });
  }
  await page.goto(appUrl);
  await wait(page, 220);
  return { browser, page, errors };
};

const navigate = async (page, hash) => {
  await page.evaluate((next) => window.OrgDownPrototype.navigate(next), hash);
  await wait(page, 220);
};

const visibleTextFloor = async (page) => page.evaluate(() => (
  [...document.querySelectorAll('#screenRoot *, .rail *, .chrome *, .overlay:not([hidden]) *')]
    .filter((element) => {
      if (element.closest('.svg-sprite')) return false;
      const size = Number.parseFloat(getComputedStyle(element).fontSize);
      return element.textContent.trim() && element.children.length === 0 && size < 12;
    })
    .slice(0, 8)
    .map((element) => `${element.tagName}.${element.className}:${getComputedStyle(element).fontSize}`)
));

const layoutAudit = async (page) => page.evaluate(() => {
  const root = document.querySelector('#screenRoot');
  const overflow = [...document.querySelectorAll('#screenRoot *')]
    .filter((element) => (
      element.scrollWidth > element.clientWidth + 1
      && getComputedStyle(element).overflowX === 'visible'
    ))
    .slice(0, 6)
    .map((element) => `${element.tagName}.${element.className}`);
  return {
    hash: location.hash,
    documentOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    bodyOverflow: document.body.scrollWidth > window.innerWidth + 1,
    rootOverflow: root ? root.scrollWidth > root.clientWidth + 1 : false,
    innerOverflow: overflow,
    viewportWidth: window.innerWidth,
    rootClientWidth: root?.clientWidth ?? 0,
    rootScrollWidth: root?.scrollWidth ?? 0,
  };
});

const definedClasses = new Set(
  [...(await readFile(join(prototypeRoot, 'styles.css'), 'utf8')).matchAll(/\.([a-zA-Z][\w-]*)/g)]
    .map((match) => match[1]),
);
const observedClasses = new Set();
const auditClasses = async (page) => {
  const names = await page.evaluate(() => {
    const found = new Set();
    document.querySelectorAll('*').forEach((element) => {
      element.classList.forEach((name) => found.add(name));
    });
    return [...found];
  });
  names.forEach((name) => observedClasses.add(name));
};

const capture = async (page, group, label) => {
  await page.evaluate(() => {
    const toast = document.querySelector('#toast');
    if (toast) toast.hidden = true;
  });
  await page.screenshot({ path: join(screenRoot, group, `${label}.png`) });
  await auditClasses(page);
};

const assertLayout = async (page, label) => {
  const audit = await layoutAudit(page);
  check(`${label} · no horizontal overflow`, !audit.documentOverflow && !audit.bodyOverflow && !audit.rootOverflow, JSON.stringify(audit));
  check(`${label} · no nested overflow`, audit.innerOverflow.length === 0, audit.innerOverflow.join(', '));
  const small = await visibleTextFloor(page);
  check(`${label} · text floor 12px`, small.length === 0, small.join(', '));
};

// ---------------------------------------------------------------------------
// Token contrast
// ---------------------------------------------------------------------------

const cssText = await readFile(join(prototypeRoot, 'styles.css'), 'utf8');
const tokenBlock = (appearance) => {
  const marker = appearance === 'dark' ? 'html[data-appearance="dark"]' : ':root';
  const start = cssText.indexOf(marker);
  if (start < 0) return {};
  const open = cssText.indexOf('{', start);
  const close = cssText.indexOf('\n}', open);
  const body = cssText.slice(open + 1, close);
  const tokens = {};
  for (const line of body.split('\n')) {
    const token = line.match(/--([\w-]+):\s*([^;]+);/);
    if (token) tokens[token[1]] = token[2].trim();
  }
  return tokens;
};
const railTokenBlock = (appearance) => {
  const marker = appearance === 'dark' ? 'html[data-appearance="dark"] .rail' : '\n.rail {';
  const start = cssText.indexOf(marker);
  if (start < 0) return {};
  const open = cssText.indexOf('{', start);
  const close = cssText.indexOf('\n}', open);
  const body = cssText.slice(open + 1, close);
  const tokens = {};
  for (const line of body.split('\n')) {
    const token = line.match(/--([\w-]+):\s*([^;]+);/);
    if (token) tokens[token[1]] = token[2].trim();
  }
  return tokens;
};
const parseColor = (value) => {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    return [0, 2, 4].map((offset) => Number.parseInt(hex[1].slice(offset, offset + 2), 16)).concat(1);
  }
  const rgba = value.match(/^rgba?\(([^)]+)\)$/i);
  if (rgba) {
    const parts = rgba[1].split(',').map((part) => Number.parseFloat(part.trim()));
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  }
  return null;
};
const over = (foreground, background) => {
  const alpha = foreground[3];
  return [
    foreground[0] * alpha + background[0] * (1 - alpha),
    foreground[1] * alpha + background[1] * (1 - alpha),
    foreground[2] * alpha + background[2] * (1 - alpha),
    1,
  ];
};
const luminance = (color) => {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
};
const ratio = (foreground, background) => {
  const left = luminance(foreground);
  const right = luminance(background);
  return (Math.max(left, right) + 0.05) / (Math.min(left, right) + 0.05);
};
const contrastReport = {};
for (const appearance of ['light', 'dark']) {
  const tokens = tokenBlock(appearance);
  const railTokens = railTokenBlock(appearance);
  const paper = over(parseColor(tokens.paper), parseColor(tokens['stage-a']));
  // The rail paints nothing of its own now: it sits on the window plane, which
  // is the shell tint composited over the stage. Contrast is measured there.
  const plane = over(parseColor(tokens['shell-tint']), parseColor(tokens['stage-a']));
  const pairs = {
    ink: tokens.ink,
    'ink-soft': tokens['ink-soft'],
    muted: tokens.muted,
    faint: tokens.faint,
    'accent-text': tokens['accent-text'],
    machine: tokens.machine,
    error: tokens.error,
    warning: tokens.warning,
  };
  contrastReport[appearance] = {};
  for (const [name, value] of Object.entries(pairs)) {
    contrastReport[appearance][name] = Number(ratio(parseColor(value), paper).toFixed(2));
    check(
      `${appearance} contrast · ${name} on paper`,
      contrastReport[appearance][name] >= 4.5,
      String(contrastReport[appearance][name]),
    );
  }
  contrastReport[appearance]['faint-on-plane'] = Number(ratio(parseColor(railTokens.faint ?? tokens.faint), plane).toFixed(2));
  check(
    `${appearance} contrast · faint on plane`,
    contrastReport[appearance]['faint-on-plane'] >= 4.5,
    String(contrastReport[appearance]['faint-on-plane']),
  );
}

// ---------------------------------------------------------------------------
// Desktop and wide screens
// ---------------------------------------------------------------------------

await rm(screenRoot, { recursive: true, force: true });
for (const group of ['desktop', 'wide', 'compact', 'mobile']) {
  await mkdir(join(screenRoot, group), { recursive: true });
}

const desktopScreens = [
  ['record-bottom', '#/record'],
  ['docs', '#/docs'],
  ['doc-body', '#/doc/limited-energy'],
  ['doc-canvas', '#/doc/limited-energy?view=canvas'],
  ['tasks-today', '#/tasks?list=today'],
  ['tasks-planned', '#/tasks?list=planned'],
  ['tasks-waiting', '#/tasks?list=waiting'],
  ['tasks-all', '#/tasks?list=all'],
  ['review-time', '#/review/time'],
  ['review-organise', '#/review/organise'],
  ['review-discover', '#/review/discover'],
  ['settings-workspace', '#/settings?section=workspace'],
  ['settings-startup', '#/settings?section=startup'],
  ['settings-appearance', '#/settings?section=appearance'],
  ['settings-timeline', '#/settings?section=timeline'],
  ['settings-capture', '#/settings?section=capture'],
  ['settings-intelligence', '#/settings?section=intelligence'],
  ['settings-data', '#/settings?section=data'],
];

{
  const { browser, page, errors } = await boot({ width: 1440, height: 1000 });
  await navigate(page, '#/record');
  const dataset = await page.evaluate(() => window.OrgDownPrototype.derive.validateDataset());
  check('dataset · validateDataset passes', dataset.ok, dataset.errors.join('; '));
  const shell = await page.evaluate(() => ({
    navs: [...document.querySelectorAll('.rail-nav .nav-row')].map((row) => row.dataset.nav),
    navReview: Boolean(document.querySelector('.rail-nav [data-nav="review"]')),
    reviewCard: Boolean(document.querySelector('.review-card')),
    railWidth: Math.round(document.querySelector('.rail').getBoundingClientRect().width),
  }));
  check('shell · rail lists three destinations', shell.navs.join(',') === 'record,docs,tasks', shell.navs.join(','));
  check('shell · 回看 is a card, not a nav row', shell.reviewCard && !shell.navReview, JSON.stringify(shell));
  check('shell · rail is 176px', shell.railWidth === 176, String(shell.railWidth));
  await page.evaluate(() => document.querySelector('.review-card').click());
  await wait(page);
  const reviewHash = await page.evaluate(() => location.hash);
  check('shell · the review card opens 回看', reviewHash.startsWith('#/review'), reviewHash);
  await navigate(page, '#/record');
  await capture(page, 'desktop', 'record-bottom');
  await assertLayout(page, 'desktop record');

  for (const [label, hash] of desktopScreens.slice(1)) {
    await navigate(page, hash);
    await capture(page, 'desktop', label);
    await assertLayout(page, `desktop ${label}`);
  }

  await navigate(page, '#/doc/limited-energy');
  await page.evaluate(() => document.querySelector('#commentLayer [data-ref-id="2"]')?.click());
  await wait(page);
  await capture(page, 'desktop', 'doc-comments');
  await assertLayout(page, 'desktop doc-comments');

  await navigate(page, '#/record');
  await page.evaluate(() => { window.OrgDownPrototype.settings.direction = 'top'; window.OrgDownPrototype.navigate('#/docs'); });
  await wait(page);
  await navigate(page, '#/record');
  await capture(page, 'desktop', 'record-top');
  await assertLayout(page, 'desktop record-top');

  await page.evaluate(() => { window.OrgDownPrototype.settings.direction = 'bottom'; window.OrgDownPrototype.settings.appearance = 'dark'; window.OrgDownPrototype.navigate('#/record'); });
  await wait(page);
  await capture(page, 'desktop', 'record-dark');
  for (const [label, hash] of [
    ['docs-dark', '#/docs'],
    ['doc-dark', '#/doc/limited-energy'],
    ['tasks-dark', '#/tasks?list=today'],
    ['review-dark', '#/review/time'],
    ['settings-dark', '#/settings?section=startup'],
  ]) {
    await navigate(page, hash);
    await capture(page, 'desktop', label);
    await assertLayout(page, `desktop ${label}`);
  }
  await page.evaluate(() => { window.OrgDownPrototype.settings.appearance = 'light'; });

  await navigate(page, '#/doc/limited-energy');
  await page.evaluate(() => document.querySelector('[data-toggle-chat]').click());
  await wait(page);
  await capture(page, 'desktop', 'doc-chat');
  await assertLayout(page, 'desktop doc-chat');
  await page.evaluate(() => document.querySelector('[data-toggle-chat]').click());

  await page.evaluate(() => window.OrgDownPrototype.openCapture({ prefill: '地图不是领土。' }));
  await wait(page);
  await capture(page, 'desktop', 'overlay-capture');
  await assertLayout(page, 'desktop capture');
  await page.evaluate(() => document.querySelector('[data-close-overlay]').click());

  await page.evaluate(() => window.OrgDownPrototype.openCommand('注意力'));
  await wait(page);
  await capture(page, 'desktop', 'overlay-command');
  await assertLayout(page, 'desktop command');
  await page.evaluate(() => document.querySelector('[data-close-overlay]').click());

  await page.evaluate(() => window.OrgDownPrototype.openCommand('这家公司还值得继续投入吗？'));
  await wait(page);
  await capture(page, 'desktop', 'overlay-answer');
  await page.evaluate(() => document.querySelector('[data-close-overlay]').click());

  await page.evaluate(() => window.OrgDownPrototype.openPalette());
  await wait(page);
  await capture(page, 'desktop', 'overlay-palette');
  await page.evaluate(() => document.querySelector('[data-close-overlay]').click());

  await page.evaluate(() => window.OrgDownPrototype.openHelp());
  await wait(page);
  await capture(page, 'desktop', 'overlay-help');
  await page.evaluate(() => document.querySelector('[data-close-overlay]').click());

  await page.evaluate(() => {
    const prototype = window.OrgDownPrototype;
    prototype.settings.openDocs = ['limited-energy'];
    prototype.settings.closedDocs = [];
    prototype.navigate('#/doc/limited-energy?view=canvas');
  });
  await wait(page);
  await page.evaluate(() => window.OrgDownPrototype.navigate('#/doc/review'));
  await wait(page);
  const tabsOpened = await page.evaluate(() => ({
    count: document.querySelectorAll('.doc-tab').length,
    active: document.querySelector('.doc-tab.active')?.textContent.trim(),
  }));
  await page.evaluate(() => document.querySelector('[data-action="open-doc"][data-slug="limited-energy"]')?.click());
  await wait(page);
  const tabRestored = await page.evaluate(() => ({
    hash: location.hash,
    active: document.querySelector('.doc-tab.active')?.textContent.trim(),
  }));
  await page.evaluate(() => document.querySelector('.doc-tab.active .doc-tab-close')?.click());
  await wait(page);
  const tabClosed = await page.evaluate(() => ({
    hash: location.hash,
    count: document.querySelectorAll('.doc-tab').length,
    open: [...window.OrgDownPrototype.settings.openDocs],
  }));
  await page.keyboard.press('Meta+Shift+t');
  await wait(page);
  const tabReopened = await page.evaluate(() => ({
    hash: location.hash,
    open: [...window.OrgDownPrototype.settings.openDocs],
    count: document.querySelectorAll('.doc-tab').length,
  }));
  check(
    'journey · tabs appear only for a second document and restore its reading',
    tabsOpened.count === 2
      && tabsOpened.active === '周回顾：我们到底在优化什么？'
      && tabRestored.hash.includes('view=canvas')
      && tabRestored.active === '有限精力，如何换来更大的产出？'
      && tabClosed.hash === '#/doc/review'
      && tabClosed.count === 0
      && tabClosed.open.length === 1
      && tabReopened.hash.includes('limited-energy')
      && tabReopened.open.length === 2
      && tabReopened.count === 2,
    JSON.stringify({ tabsOpened, tabRestored, tabClosed, tabReopened }),
  );

  await page.evaluate(() => window.OrgDownPrototype.openExport('limited-energy'));
  await wait(page);
  await page.evaluate(() => document.querySelector('[data-action="export-generate"]').click());
  await wait(page);
  await capture(page, 'desktop', 'overlay-export');
  await assertLayout(page, 'desktop export');
  await page.evaluate(() => document.querySelector('[data-close-overlay]').click());

  for (const [label, scenario] of [
    ['state-empty-record', 'empty-record'],
    ['state-empty-docs', 'empty-docs'],
    ['state-empty-tasks', 'empty-tasks'],
    ['state-empty-discover', 'empty-discover'],
    ['state-offline', 'offline'],
    ['state-missing-file', 'missing-file'],
    ['state-write-failure', 'write-failure'],
  ]) {
    await page.evaluate((value) => window.OrgDownPrototype.setScenario(value), scenario);
    await wait(page);
    if (scenario === 'empty-record') await navigate(page, '#/record');
    else if (scenario === 'empty-docs') await navigate(page, '#/docs');
    else if (scenario === 'empty-tasks') await navigate(page, '#/tasks?list=today');
    else if (scenario === 'empty-discover') await navigate(page, '#/review/discover');
    else if (scenario === 'missing-file') await navigate(page, '#/doc/limited-energy');
    else if (scenario === 'offline') await navigate(page, '#/record');
    else await navigate(page, '#/record');
    await page.evaluate((value) => window.OrgDownPrototype.setScenario(value), scenario);
    await wait(page);
    if (scenario === 'write-failure') {
      await page.evaluate(() => {
        const composer = document.querySelector('#recordComposer');
        composer.value = '这条写不进去的草稿。';
        composer.dispatchEvent(new Event('input', { bubbles: true }));
        composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
      await wait(page);
    }
    await capture(page, 'desktop', label);
    await assertLayout(page, `desktop ${label}`);
    await page.evaluate(() => window.OrgDownPrototype.clearScenario());
  }

  check('desktop · console clean', errors.length === 0, errors.join(' | '));
  await browser.close();
}

// ---------------------------------------------------------------------------
// Wide and compact
// ---------------------------------------------------------------------------

for (const [group, viewport] of [
  ['wide', { width: 1920, height: 1080 }],
  ['compact', { width: 720, height: 500 }],
]) {
  const { browser, page, errors } = await boot(viewport);
  for (const [label, hash] of [
    ['record', '#/record'],
    ['docs', '#/docs'],
    ['doc', '#/doc/limited-energy'],
    ['review', '#/review/time'],
  ]) {
    await navigate(page, hash);
    await capture(page, group, label);
    await assertLayout(page, `${group} ${label}`);
  }
  check(`${group} · console clean`, errors.length === 0, errors.join(' | '));
  await browser.close();
}

// ---------------------------------------------------------------------------
// Welcome
// ---------------------------------------------------------------------------

{
  const { browser, page, errors } = await boot({ width: 1440, height: 1000 }, { fresh: true });
  await navigate(page, '#/welcome');
  await capture(page, 'desktop', 'welcome');
  await assertLayout(page, 'desktop welcome');
  await page.evaluate(() => document.querySelector('[data-action="choose-workspace"]').click());
  await wait(page);
  await capture(page, 'desktop', 'welcome-permission');
  check('welcome · permission step appears', await page.evaluate(() => Boolean(document.querySelector('[data-action="confirm-workspace"]'))));
  await page.evaluate(() => document.querySelector('[data-action="confirm-workspace"]').click());
  await wait(page);
  const started = await page.evaluate(() => ({
    hash: location.hash,
    onboarded: window.OrgDownPrototype.settings.onboarded,
    path: window.OrgDownPrototype.settings.workspacePath,
  }));
  check('welcome · starts in the record', started.hash === '#/record' && started.onboarded && started.path === '~/org_bkup', JSON.stringify(started));
  check('welcome · console clean', errors.length === 0, errors.join(' | '));
  await browser.close();
}

// ---------------------------------------------------------------------------
// Mobile
// ---------------------------------------------------------------------------

{
  const { browser, page, errors } = await boot(
    { width: 390, height: 844 },
    { hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  );
  for (const [label, hash] of [
    ['record', '#/record'],
    ['docs', '#/docs'],
    ['doc', '#/doc/limited-energy'],
    ['doc-canvas', '#/doc/limited-energy?view=canvas'],
    ['tasks', '#/tasks?list=today'],
    ['review', '#/review/time'],
    ['review-organise', '#/review/organise'],
    ['review-discover', '#/review/discover'],
    ['settings', '#/settings?section=startup'],
    ['welcome', '#/welcome'],
  ]) {
    await navigate(page, hash);
    await capture(page, 'mobile', label);
    await assertLayout(page, `mobile ${label}`);
  }

  await navigate(page, '#/record');
  await page.evaluate(() => document.querySelector('[data-record-id="r-1042"]').click());
  await wait(page);
  const actions = await page.evaluate(() => ({
    open: !document.querySelector('#mobileActions').hidden,
    buttons: [...document.querySelectorAll('#mobileActions [data-action]')].map((button) => button.dataset.action),
  }));
  check('mobile · record actions open', actions.open && actions.buttons.includes('open-source'), JSON.stringify(actions));
  await capture(page, 'mobile', 'record-actions');
  await page.evaluate(() => document.querySelector('#mobileActions [data-action="close-mobile-actions"]').click());

  await page.evaluate(() => document.querySelector('[data-record-id="r-1305"]').click());
  await wait(page);
  await page.evaluate(() => document.querySelector('#mobileActions [data-action="open-source"]').click());
  await wait(page);
  check('mobile · source opens a document', await page.evaluate(() => location.hash === '#/doc/limited-energy'));

  await page.evaluate(() => window.OrgDownPrototype.navigate('#/docs'));
  await wait(page);
  await page.evaluate(() => document.querySelector('[data-open-capture]').click());
  await wait(page);
  await capture(page, 'mobile', 'capture');
  await assertLayout(page, 'mobile capture');

  check('mobile · console clean', errors.length === 0, errors.join(' | '));
  await browser.close();
}

// ---------------------------------------------------------------------------
// Journeys
// ---------------------------------------------------------------------------

{
  const { browser, page, errors } = await boot({ width: 1440, height: 1000 });
  await navigate(page, '#/record');

  const added = await page.evaluate(() => {
    const before = window.OrgDownPrototype.data.records.length;
    const composer = document.querySelector('#recordComposer');
    composer.value = '这是一条走完整条路径的随记。';
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return { before, after: window.OrgDownPrototype.data.records.length };
  });
  check('journey · inline capture adds one record', added.after === added.before + 1, JSON.stringify(added));

  const ime = await page.evaluate(() => {
    const before = window.OrgDownPrototype.data.records.length;
    const composer = document.querySelector('#recordComposer');
    composer.value = '组词中的回车';
    composer.dispatchEvent(new Event('input', { bubbles: true }));
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    Object.defineProperty(event, 'isComposing', { value: true });
    composer.dispatchEvent(event);
    return { before, after: window.OrgDownPrototype.data.records.length };
  });
  check('journey · IME Enter does not submit', ime.after === ime.before, JSON.stringify(ime));

  const edit = await page.evaluate(() => {
    const record = window.OrgDownPrototype.data.records.find((item) => item.id === 'r-1305');
    const before = record.at;
    document.querySelector('[data-record-id="r-1305"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    return { before };
  });
  await wait(page, 80);
  const saved = await page.evaluate((before) => {
    const editor = document.querySelector('#recordEditor');
    editor.value = '先补完这一节的反例，然后合上资料。';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true }));
    const record = window.OrgDownPrototype.data.records.find((item) => item.id === 'r-1305');
    return { text: record.text, sameTime: record.at === before, editing: Boolean(document.querySelector('#recordEditor')) };
  }, edit.before);
  check('journey · edit keeps the timestamp', saved.text.startsWith('先补完') && saved.sameTime && !saved.editing, JSON.stringify(saved));

  const todo = await page.evaluate(() => {
    const before = window.OrgDownPrototype.data.tasks.length;
    document.querySelector('[data-record-id="r-1305"]').click();
    const label = document.querySelector('.moment.selected .moment-actions button')?.textContent.trim();
    document.querySelector('.moment.selected .moment-actions button')?.click();
    return { before, label, after: window.OrgDownPrototype.data.tasks.length, hash: location.hash };
  });
  check('journey · existing TODO opens without a duplicate', todo.label === '已有待办 · 打开' && todo.before === todo.after, JSON.stringify(todo));

  await navigate(page, '#/record');
  await page.evaluate(() => document.querySelector('[data-action="toggle-direction"]').click());
  await wait(page);
  const top = await page.evaluate(() => {
    const stream = document.querySelector('.record-stream');
    return {
      composerFirst: stream.firstElementChild?.id === 'recordComposerWrap',
      composerPosition: getComputedStyle(document.querySelector('#recordComposerWrap')).position,
      scrollTop: document.querySelector('#screenRoot').scrollTop,
    };
  });
  check('journey · newest-on-top puts the composer first', top.composerFirst && top.composerPosition === 'static', JSON.stringify(top));

  await page.evaluate(() => document.querySelector('[data-action="toggle-direction"]').click());
  await wait(page);
  const bottom = await page.evaluate(() => {
    const stream = document.querySelector('.record-stream');
    return {
      composerLast: stream.lastElementChild?.id === 'recordComposerWrap',
      composerPosition: getComputedStyle(document.querySelector('#recordComposerWrap')).position,
      atBottom: Math.abs(document.querySelector('#screenRoot').scrollTop + document.querySelector('#screenRoot').clientHeight - document.querySelector('#screenRoot').scrollHeight) < 3,
    };
  });
  check('journey · newest-at-bottom starts at the composer', bottom.composerLast && bottom.composerPosition === 'sticky' && bottom.atBottom, JSON.stringify(bottom));

  await navigate(page, '#/review/organise');
  const organise = await page.evaluate(() => ({
    before: window.OrgDownPrototype.data.proposals.length,
    target: window.OrgDownPrototype.data.proposals[0]?.targetDoc,
  }));
  await page.evaluate(() => document.querySelector('[data-action="accept-proposal"]')?.click());
  await wait(page);
  const organised = await page.evaluate(() => ({
    after: window.OrgDownPrototype.data.proposals.length,
    hash: location.hash,
    section: [...document.querySelectorAll('.doc-section h2')].map((heading) => heading.textContent.trim()).includes('从随记整理'),
  }));
  check('journey · review proposal lands in the target document', organised.after === organise.before - 1 && organised.hash === `#/doc/${organise.target}` && organised.section, JSON.stringify({ organise, organised }));

  await navigate(page, '#/doc/limited-energy');
  await page.evaluate(() => document.querySelector('[data-toggle-chat]').click());
  await wait(page);
  const docText = () => page.evaluate(() => (
    window.OrgDownPrototype.derive.docBySlug('limited-energy').sections
      .flatMap((section) => section.paragraphs).map((paragraph) => paragraph.text).join('\n')
  ));
  const beforeProposal = await docText();
  await page.evaluate(() => {
    document.querySelectorAll('.mode-tabs button')[1]?.click();
    const input = document.querySelector('#chatInput');
    input.value = '把第 2 段收紧一点。';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true }));
  });
  await wait(page);
  const proposedBlock = await page.evaluate(() => document.querySelectorAll('.doc-proposal').length);
  const proposedText = await docText();
  await page.evaluate(() => document.querySelector('.doc-proposal [data-action="accept-doc-proposal"]')?.click());
  await wait(page);
  const accepted = await page.evaluate(() => ({
    proposals: document.querySelectorAll('.doc-proposal').length,
  }));
  const acceptedText = await docText();
  check(
    'journey · AI edits wait for acceptance',
    proposedBlock === 1
      && proposedText === beforeProposal
      && accepted.proposals === 0
      && acceptedText.includes('能够容纳一次完整比较'),
    JSON.stringify({ proposedBlock, unchangedBeforeAccept: proposedText === beforeProposal, accepted, changedAfterAccept: acceptedText.includes('能够容纳一次完整比较') }),
  );

  await page.evaluate(() => window.OrgDownPrototype.openExport('limited-energy'));
  await wait(page);
  await page.evaluate(() => document.querySelector('[data-action="export-generate"]').click());
  await wait(page);
  const exported = await page.evaluate(() => ({
    result: Boolean(document.querySelector('.export-result')),
    lie: document.querySelector('#exportBody')?.textContent.includes('已写入') ?? false,
    demo: document.querySelector('#exportBody')?.textContent.includes('不会写入文件') ?? false,
  }));
  check('journey · export preview is honest', exported.result && !exported.lie && exported.demo, JSON.stringify(exported));

  await page.evaluate(() => { window.OrgDownPrototype.settings.agent = false; window.OrgDownPrototype.openCommand('我该先做什么？'); });
  await wait(page);
  const agentOff = await page.evaluate(() => ({
    state: document.querySelector('#commandAgentState')?.textContent,
    disabled: Boolean(document.querySelector('.command-disabled')),
  }));
  check('journey · agent off falls back to search', agentOff.disabled && agentOff.state.includes('未连接'), JSON.stringify(agentOff));

  check('journey · console clean', errors.length === 0, errors.join(' | '));
  await browser.close();
}

// ---------------------------------------------------------------------------
// Static audits and report
// ---------------------------------------------------------------------------

const appSource = await readFile(join(prototypeRoot, 'app.js'), 'utf8');
const literalActions = new Set([...appSource.matchAll(/data-action="([a-z][a-z-]+)"/g)].map((match) => match[1]));
const handledActions = new Set([...appSource.matchAll(/case '([^']+)'/g)].map((match) => match[1]));
const missingActions = [...literalActions].filter((action) => !handledActions.has(action));
check('actions · every literal action is handled', missingActions.length === 0, missingActions.join(', '));

const missingClasses = [...observedClasses].filter((name) => !definedClasses.has(name)).sort();
check('styles · every rendered class is defined', missingClasses.length === 0, missingClasses.join(', '));

const report = {
  generatedAt: new Date().toISOString(),
  viewports: ['1440×1000', '1920×1080', '720×500', '390×844'],
  screenshots: 0,
  contrast: contrastReport,
  checks,
  missingActions,
  missingClasses,
  status: failures.length === 0 ? 'pass' : 'fail',
  failures,
};
const { readdir } = await import('node:fs/promises');
const countPngs = async (directory) => {
  let total = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    total += entry.isDirectory() ? await countPngs(path) : entry.name.endsWith('.png') ? 1 : 0;
  }
  return total;
};
report.screenshots = await countPngs(screenRoot);
await mkdir(reportRoot, { recursive: true });
await writeFile(join(reportRoot, 'layout-report.json'), `${JSON.stringify(report, null, 2)}\n`);

console.log(`Rendered ${report.screenshots} screenshots.`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('PASS layout, interaction, action and console checks');
