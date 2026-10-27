#!/usr/bin/env node
/**
 * What a menu promises with the keyboard (`docs/design-system.md` §8).
 *
 * > Menus: `Escape` closes and returns focus to the trigger, arrow keys move
 * > between items, `Tab` leaves.
 *
 * That is a written rule, and `OverflowMenu` implements it — but a rule about
 * *where focus goes* can only be judged where there is a real window, a real
 * portal and a real focus order. This probe opens the menus this application
 * actually draws (the note page's 导出文稿, an entry card's 更多操作, a task
 * row's 更多：…) in the **packaged** application and asks three questions of
 * each:
 *
 * 1. does `Escape` close it, and is the **trigger** the thing that has focus
 *    afterwards (a menu that closes and drops focus on the body loses the
 *    keyboard reader's place);
 * 2. does `ArrowDown` move focus **into** the menu;
 * 3. does `Tab` leave — the menu closes rather than staying open behind the
 *    reader.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/menu-keys-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-menu-keys');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const origin = 'http://127.0.0.1:4317';

const day = new Date();
const dayName = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });
mkdirSync(join(workspace, 'journal', String(day.getFullYear())), { recursive: true });
writeFileSync(
  join(workspace, 'notes/menu-note.org'),
  ['#+TITLE: 菜单文稿', '', '* 摘要', '  一篇用来开菜单的文稿。', ''].join('\n'),
);
writeFileSync(
  join(workspace, 'journal', String(day.getFullYear()), `${dayName}.org`),
  [
    `#+TITLE: ${dayName}`,
    '',
    `* ${dayName}`,
    '** 09:00 menu-entry',
    '  :PROPERTIES:',
    '  :ID: menu-entry',
    `  :CREATED: ${dayName}T01:00:00.000Z`,
    `  :UPDATED: ${dayName}T01:00:00.000Z`,
    '  :END:',
    '  一条用来开菜单的记录。',
    '',
    `* ${dayName} 下午`,
    '** 14:00 menu-task',
    '  :PROPERTIES:',
    '  :ID: menu-task',
    `  :CREATED: ${dayName}T02:00:00.000Z`,
    `  :UPDATED: ${dayName}T02:00:00.000Z`,
    '  :END:',
    '  这是一条带待办的记录：',
    '  - [ ] 一件待办事项',
    '',
  ].join('\n'),
);

/** One menu: where it is, what opens it, and what has to be hovered first. */
const CASES = [
  {
    what: '文稿页的「导出文稿」',
    route: '/notes/menu-note',
    label: '导出文稿',
  },
  {
    what: '条目卡的「更多操作」',
    route: '/timeline',
    label: '更多操作',
    // The card's controls appear on hover (`ADR-0034`); the probe shows them the
    // way a pointer does.
    hover: '[data-entry-id]',
  },
  {
    what: '待办行的「更多：…」',
    route: '/tasks?list=all',
    label: '更多：',
  },
];

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-menu-keys-data') },
});

try {
  const page = await (async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const found = application.windows().find((candidate) => !candidate.url().includes('capture='));
      if (found !== undefined) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('the window never appeared');
  })();

  await page.waitForTimeout(4000);

  for (const { what, route, label, hover } of CASES) {
    await page.goto(`${origin}${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1600);
    if (hover !== undefined) {
      await page.locator(hover).first().hover();
      await page.waitForTimeout(300);
    }

    const trigger = page.getByRole('button', { name: label, exact: false }).first();
    await trigger.waitFor({ timeout: 20_000 });

    /*
     * 1. Escape closes it, and the trigger has the focus afterwards.
     *
     * The caret goes **into** the menu first: a menu whose focus never left the
     * trigger would pass a weaker check for the wrong reason, and the reader the
     * rule is about is the one who has already walked into the list.
     */
    await trigger.click();
    await page.waitForTimeout(300);
    if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
      throw new Error(`${what}：点开之后 aria-expanded 不是 true。`);
    }
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(250);
    const walkedIn = await page.evaluate(
      () => document.activeElement?.closest('[role="menu"]') !== null,
    );
    if (!walkedIn) {
      throw new Error(`${what}：ArrowDown 之后焦点没有进到菜单里。`);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    if ((await trigger.getAttribute('aria-expanded')) !== 'false') {
      throw new Error(`${what}：Escape 没有把它关掉。`);
    }
    const focused = await page.evaluate(() => {
      const active = document.activeElement;
      return {
        label: active?.getAttribute('aria-label') ?? active?.textContent?.trim().slice(0, 20) ?? '',
        haspopup: active?.getAttribute('aria-haspopup') ?? '',
      };
    });
    if (focused.haspopup !== 'menu') {
      throw new Error(`${what}：Escape 之后焦点没有回到触发它的那个按钮（落在「${focused.label}」上）。`);
    }
    console.log(`${what.padEnd(24)} Escape 关掉 ✓ 焦点回到触发按钮`);

    /* 2. ArrowDown goes into the menu. */
    await trigger.click();
    await page.waitForTimeout(250);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(250);
    const inside = await page.evaluate(
      () => document.activeElement?.closest('[role="menu"]') !== null,
    );
    if (!inside) {
      throw new Error(`${what}：ArrowDown 之后焦点没有进到菜单里。`);
    }
    console.log(`${what.padEnd(24)} ArrowDown 进菜单 ✓`);

    /* 3. Tab leaves, and the menu does not stay open behind the reader. */
    await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
    if ((await trigger.getAttribute('aria-expanded')) === 'true') {
      throw new Error(`${what}：Tab 之后菜单还开着。`);
    }
    console.log(`${what.padEnd(24)} Tab 离开 ✓ 菜单关上了`);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
} finally {
  await application.close();
}
