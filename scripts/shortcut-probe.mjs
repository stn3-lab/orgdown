#!/usr/bin/env node
/**
 * Every chord this application advertises, pressed (`ADR-0220`'s family).
 *
 * `ADR-0220` found the editor keeping a whole keyboard to itself that did
 * nothing — not because anything was written wrong, but because a piece was
 * never installed, and a key bound to nothing is not an error: it is silence.
 * The same silence can hide in the application's own vocabulary, which is
 * registered as commands and then has to be reachable from the keyboard on the
 * page a reader is on. This probe presses **every chord the command registry
 * advertises** in the packaged application and checks that each one does what
 * its own title says:
 *
 * | Chord | What it promises |
 * | :--- | :--- |
 * | `⌘⇧P` | 命令面板 |
 * | `⌘1` … `⌘6` | the six places |
 * | `⌘,` | 设置 |
 * | `⌘I` | 对话 |
 * | `⌘P` | 跳到文稿… |
 * | `⌘K` | 搜索工作区 |
 * | `⌘⇧I` | 快速捕捉 |
 *
 * Two of the advertised chords are deliberately **not** here: `⌘⇧T` reopens a
 * note that was closed *in this session* (which means the probe would have to
 * close one first, and closing is the tab strip's own act), and the undo chords
 * are exercised by the editor's tests. Both are named in the ADR rather than
 * quietly left out.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/shortcut-probe.mjs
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

const workspace = join(tmpdir(), 'orgdown-shortcuts');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const origin = 'http://127.0.0.1:4317';

const day = new Date();
const dayName = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });
mkdirSync(join(workspace, 'journal', String(day.getFullYear())), { recursive: true });
writeFileSync(
  join(workspace, 'notes/shortcut-note.org'),
  ['#+TITLE: 快捷键文稿', '', '* 摘要', '  一篇用来按快捷键的文稿。', ''].join('\n'),
);
writeFileSync(
  join(workspace, 'journal', String(day.getFullYear()), `${dayName}.org`),
  [
    `#+TITLE: ${dayName}`,
    '',
    `* ${dayName}`,
    '** 09:00 shortcut-entry',
    '  :PROPERTIES:',
    '  :ID: shortcut-entry',
    `  :CREATED: ${dayName}T01:00:00.000Z`,
    `  :UPDATED: ${dayName}T01:00:00.000Z`,
    '  :END:',
    '  一条用来按快捷键的记录。',
    '',
  ].join('\n'),
);

/** One chord, and how the probe knows it arrived somewhere. */
const CASES = [
  {
    what: '⌘⇧P 命令面板',
    chord: 'Meta+Shift+P',
    from: '/timeline',
    check: async (page) => (await page.getByLabel('搜索命令').count()) > 0,
    done: '面板里能看到命令行',
  },
  {
    what: '⌘1 随记',
    chord: 'Meta+1',
    from: '/notes',
    check: async (page) => page.url().endsWith('/timeline'),
    done: '地址落在 /timeline',
  },
  {
    what: '⌘2 待办',
    chord: 'Meta+2',
    from: '/timeline',
    check: async (page) => page.url().endsWith('/tasks'),
    done: '地址落在 /tasks',
  },
  {
    what: '⌘3 文稿',
    chord: 'Meta+3',
    from: '/timeline',
    check: async (page) => page.url().endsWith('/notes'),
    done: '地址落在 /notes',
  },
  {
    what: '⌘4 回看·发现',
    chord: 'Meta+4',
    from: '/timeline',
    check: async (page) => page.url().endsWith('/review/discover'),
    done: '地址落在 /review/discover',
  },
  {
    what: '⌘5 回看·时间',
    chord: 'Meta+5',
    from: '/timeline',
    check: async (page) => page.url().endsWith('/review/time'),
    done: '地址落在 /review/time',
  },
  {
    what: '⌘6 回看·整理',
    chord: 'Meta+6',
    from: '/timeline',
    check: async (page) => page.url().endsWith('/review/organise'),
    done: '地址落在 /review/organise',
  },
  {
    what: '⌘, 设置',
    chord: 'Meta+,',
    from: '/timeline',
    /*
     * Settings are a page (`ADR-0266`), so the chord arrives at an address
     * rather than opening a sheet over the page that happened to be on screen.
     */
    check: async (page) =>
      page.url().endsWith('/settings') && (await page.getByRole('heading', { name: '设置' }).count()) > 0,
    done: '地址落在 /settings',
  },
  {
    what: '⌘I 对话',
    chord: 'Meta+I',
    from: '/timeline',
    check: async (page) => (await page.getByLabel('对话').count()) > 0,
    done: '对话面板开了',
  },
  {
    what: '⌘P 跳到文稿…',
    chord: 'Meta+P',
    from: '/timeline',
    check: async (page) => (await page.getByLabel('跳转到文稿').count()) > 0,
    done: '切换器开了',
  },
  {
    what: '⌘K 搜索工作区',
    chord: 'Meta+K',
    from: '/timeline',
    check: async (page) =>
      (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '搜索工作区',
    done: '搜索框拿到了焦点',
  },
  {
    what: '⌘⇧I 快速捕捉',
    chord: 'Meta+Shift+I',
    from: '/timeline',
    check: async (page) => (await page.getByRole('dialog', { name: '快速捕捉' }).count()) > 0,
    done: '捕捉对话框开了',
  },
];

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-shortcuts-data') },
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
  console.log(`工作区：1 篇文稿 + ${dayName} 的一条记录`);

  for (const scenario of CASES) {
    const { what, chord, from, check, done } = scenario;
    // Every case starts from a known place, with nothing open: these chords are
    // about where a reader is, and a leftover dialog would answer for them.
    await page.goto(`${origin}${from}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);

    await page.keyboard.press(chord);
    await page.waitForTimeout(900);

    if (!(await check(page))) {
      throw new Error(`${what}：按下去之后没有到达该到的地方（地址 ${page.url()}）`);
    }
    console.log(`${what.padEnd(18)} ✓ ${done}`);

    // Put the window back: a dialog or a panel left open would answer the next
    // case's check whether or not its own chord works.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
} finally {
  await application.close();
}
