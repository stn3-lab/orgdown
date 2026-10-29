#!/usr/bin/env node
/**
 * Every text field, and whether the ring agrees with the shape of the field.
 *
 * `ADR-0120` decided the rule — a field that is one rounded element rings itself;
 * a bare input on a rounded surface rings the surface, which is why the surface
 * carries `data-field` — but the list of fields it was decided *about* lived in
 * one afternoon's throwaway probe. That list is this file: without it, the next
 * screen with an input has nobody asking whether its ring and its corners are
 * the same control drawn twice.
 *
 * Run it through the host, which starts the application and sets `ORG_BASE`:
 *
 * ```bash
 * node scripts/ui-probe.mjs scripts/focus-ring-probe.mjs --seed demo
 * ```
 *
 * It focuses each field the way a keyboard would, reads where the ring actually
 * landed (`getComputedStyle` on the element and on its `[data-field]` owner), and
 * fails when a square ring is drawn inside a rounded surface — or when a field
 * takes focus with no ring at all.
 *
 * One kind of field is allowed to draw no ring: one that carries
 * `data-field-focus="caret"`, which says the field holds the caret whenever it
 * is on screen and states focus itself (`ADR-0273`). The declaration is not
 * taken on trust — the cue it promises is measured, and a declared field whose
 * cue is missing fails like any other.
 *
 * Add a row here when a screen gains a field, and one when it is removed.
 */

import { openPage } from './lib/browser.mjs';

/**
 * The screens with fields, and how to get each one ready.
 *
 * `open` is the gesture the field needs beyond loading the page — opening a
 * dialog, asking a note to be renamed — because a probe that only ever sees the
 * default state is a probe that misses the fields behind a button.
 */
const SCREENS = [
  { name: '/notes（列表与新建行）', route: '/notes' },
  { name: '/notes/:slug（重命名标题）', route: '/notes/%E9%97%B4%E9%9A%94%E9%87%8D%E5%A4%8D', open: 'rename' },
  { name: '/tasks（添加与筛选）', route: '/tasks' },
  { name: '/timeline（书写框）', route: '/timeline' },
  { name: '/timeline（搜索行）', route: '/timeline', open: 'search' },
  { name: '快速切换器', route: '/notes', open: 'switcher' },
  { name: '/review/time', route: '/review/time' },
  { name: '/review/organise', route: '/review/organise' },
  { name: '/review/discover', route: '/review/discover' },
  { name: '/settings', route: '/settings' },
  { name: '命令面板', route: '/timeline', open: 'palette' },
];

/*
 * Two fields are behind a conversation rather than a button and are not swept
 * here: the chat panel's own composer (`ChatPanel.tsx`) and the AI answer card's
 * follow-up row (`WorkspaceAnswerCard.tsx`). Both need an answer on screen to
 * exist, so covering them means driving a model — a probe of its own, not a row
 * in this list.
 */

/**
 * Measures every text field on the open page.
 *
 * Runs inside the browser (through `page.evaluate`): what a field's ring does is
 * a question only the browser can answer, and the answer is the two measurements
 * `ADR-0120` is about — the radius of the element that draws the ring, and the
 * radius of the surface the user sees.
 *
 * @returns One row per field.
 */
function measureInBrowser() {
  const TEXT_TYPES = ['text', 'search', 'email', 'url', 'password', 'number', 'tel'];

  /** Whether an element is a text field. */
  const isTextField = (element) =>
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLInputElement && TEXT_TYPES.includes(element.type));

  /** Whether the element is on screen. */
  const isVisible = (element) => element.getClientRects().length > 0;

  /** The radius the element is drawn with. */
  const radiusOf = (element) => Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;

  /** How to name an element in a report. */
  const nameOf = (element) =>
    element.getAttribute('aria-label') ??
    element.getAttribute('placeholder') ??
    element.getAttribute('name') ??
    element.className.toString().split(' ').slice(0, 3).join('.');

  /** The nearest rounded box the field sits in, which is what the user sees. */
  const shellOf = (element) => {
    let node = element.parentElement;
    let depth = 0;
    while (node !== null && node !== document.body && depth < 6) {
      if (radiusOf(node) >= 8) {
        return node;
      }
      node = node.parentElement;
      depth += 1;
    }
    return null;
  };

  return [...document.querySelectorAll('input, textarea')]
    .filter((element) => isTextField(element) && isVisible(element))
    .map((element) => {
      /*
       * Focused the way the field is focused in use. `:focus-visible` matches a
       * focused text field whatever the pointer did, so this is the same ring the
       * keyboard sees (`ADR-0120`).
       */
      element.focus();

      const marked = element.closest('[data-field]');
      const ring = marked ?? element;
      const ringStyle = getComputedStyle(ring);
      const ringRadius = radiusOf(ring);
      const shell = shellOf(element);
      const ringDrawn = ringStyle.outlineStyle !== 'none' && Number.parseFloat(ringStyle.outlineWidth) > 0;

      /*
       * A field may declare that it states focus itself (`ADR-0273`). The
       * journal's prompt is the case: it holds the caret whenever it is on
       * screen, so a ring around it is permanent frame rather than a sign of
       * focus. The exemption is not a word — the cue it promises is measured
       * here, and a declared field with no cue still fails.
       */
      const declaresCue = ring.getAttribute('data-field-focus') === 'caret';
      const axis = declaresCue ? ring.querySelector('[data-composer-axis]') : null;
      const cue = axis === null ? null : getComputedStyle(axis).borderLeftStyle;

      return {
        field: nameOf(element),
        ringOn: ring === element ? '字段自己' : `表面：${nameOf(ring)}`,
        ringRadius,
        shell: shell === null ? null : { name: nameOf(shell), radius: radiusOf(shell) },
        ringDrawn,
        declaresCue,
        cue,
        problem: declaresCue
          ? cue !== 'solid'
            ? '声明由插入符表示焦点，轴线却没有实质状态'
            : null
          : !ringDrawn
            ? '聚焦了却没有环'
            : ringRadius < 8 && shell !== null
              ? '方环画在圆角表面里'
              : null,
      };
    });
}

/** Renames the note's title, which is where that field lives. */
const openRename = async (page) => {
  // The title itself is the control (`title="重命名"`), not a button beside it.
  const button = page.locator('button[title="重命名"]').first();
  if ((await button.count()) > 0) {
    await button.click();
    await page.waitForTimeout(300);
  }
};

/** Opens the command palette, which has a field of its own. */
const openPalette = async (page) => {
  await page.keyboard.press('Meta+k');
  await page.waitForTimeout(300);
};

/** Opens the quick switcher, and its field, with the chord the app uses. */
const openSwitcher = async (page) => {
  await page.keyboard.press('Meta+p');
  await page.waitForTimeout(300);
};

/** Opens the timeline's search line, which is a field with no surface. */
const openSearch = async (page) => {
  const button = page.locator('button[aria-label="搜索"]').first();
  if ((await button.count()) > 0) {
    await button.click();
    await page.waitForTimeout(300);
  }
};

const { browser, page } = await openPage({ viewport: { width: 1440, height: 1000 } });
let failures = 0;
let fields = 0;

for (const screen of SCREENS) {
  await page.goto(`${process.env.ORG_BASE}${screen.route}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  if (screen.open === 'rename') {
    await openRename(page);
  }
  if (screen.open === 'search') {
    await openSearch(page);
  }
  if (screen.open === 'switcher') {
    await openSwitcher(page);
  }
  if (screen.open === 'palette') {
    await openPalette(page);
  }

  const rows = await page.evaluate(measureInBrowser);
  const problems = rows.filter((row) => row.problem !== null);
  fields += rows.length;
  failures += problems.length;
  console.log(`\n${screen.name} — ${rows.length} 个输入`);
  for (const row of rows) {
    console.log(
      `  ${row.problem === null ? '✓' : '✗'} ${row.field} · ` +
        (row.declaresCue
          ? `焦点由插入符表示（轴线 ${row.cue ?? '无'}）`
          : `环在 ${row.ringOn}（半径 ${row.ringRadius}px）` +
            `${row.shell === null ? ' · 没有圆角外壳' : ` · 外壳 ${row.shell.name}（半径 ${row.shell.radius}px）`}`) +
        `${row.problem === null ? '' : ` · ${row.problem}`}`,
    );
  }
}

console.log(`\n共 ${fields} 个输入，${failures} 个不合格。`);
await browser.close();

/*
 * Throwing rather than exiting: the runner stops the server it started in a
 * `finally`, and a probe that exits the process leaves that server behind — which
 * is how the next run ends up probing an orphan on the port. A probe that throws
 * is a command that failed (`docs/guides/ui-probes.md`).
 */
if (failures > 0) {
  throw new Error(`${failures} 个输入框的焦点环与它所在的形状对不上`);
}
