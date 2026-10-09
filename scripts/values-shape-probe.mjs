#!/usr/bin/env node
/**
 * The switch, in the application people actually run (`ADR-0257`).
 *
 * `docs/design/values-as-shapes.md` §6 asks a person to open a note with all six
 * values, turn 「把值画成形状」 on, and check four things by hand: the values read as
 * what they mean, a click brings the writing back, switching keeps the caret, and
 * saving writes nothing new. Three of those are component tests; this probe is
 * the fourth question, which only a real application can answer — *does the
 * setting do anything in the build that ships?*
 *
 * It drives the **packaged** application, on a copy of the demo workspace with
 * one note written into it, and reads the editor's own lines rather than a
 * screenshot: off, the screen says `[#A]`, `:方法:` and `<2026-09-21 Mon 09:12>`;
 * on, it says `#A`, `方法` and `2026年9月21日 周一 09:12`, and the planning line
 * becomes its sentence. The file on disk is compared byte for byte afterwards,
 * because the one thing the switch may not do is write.
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/values-shape-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = mkdtempSync(join(tmpdir(), 'orgdown-values-probe-'));
cpSync(join(repo, 'packages/orgdown-fixtures/workspaces/demo'), workspace, { recursive: true });
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** One note holding every value the switch draws. */
const NOTE = [
  '#+TITLE: 值长什么样',
  '',
  '* TODO [#A] 把这件事做完 :方法:',
  '  会议在 <2026-09-21 Mon 09:12> 开始，别迟到。',
  '  SCHEDULED: <2026-09-21 Mon>',
  '  :PROPERTIES:',
  '  :SINCE: 2019',
  '  :END:',
  '',
].join('\n');

const notePath = join(workspace, 'notes', '值长什么样.org');
writeFileSync(notePath, NOTE, 'utf8');
const before = readFileSync(notePath, 'utf8');

const failures = [];

const check = (what, ok, detail = '') => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${what}${ok || detail === '' ? '' : ` — ${detail}`}`);
  if (!ok) {
    failures.push(what);
  }
};

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-values-probe-userdata') },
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

  await page.waitForTimeout(5000);
  const origin = new URL(page.url()).origin;
  await page.goto(`${origin}/notes/${encodeURIComponent('值长什么样')}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(3000);

  /**
   * What the editor draws, which is the screen rather than the file.
   *
   * Two sources rather than one: a line of text is a `.cm-line`, while a property
   * drawer is replaced by a **block widget** whose rows are drawn by React inside
   * `cm-org-properties` — reading only the lines would report the drawer as
   * missing when it is in fact drawn.
   */
  const lines = async () => {
    const text = await page.locator('.cm-line').allInnerTexts();
    const widgets = await page.locator('.cm-org-properties').allInnerTexts();
    return [...text, ...widgets].map((line) => line.trim()).filter((line) => line !== '');
  };

  const off = (await lines()).join(' | ');
  check('关闭时屏幕上就是文件里写的', off.includes('[#A]') && off.includes(':方法:'), off);
  check('关闭时时间戳还是它的字符', off.includes('<2026-09-21 Mon 09:12>'), off);
  check('关闭时计划行还是关键字', off.includes('SCHEDULED:'), off);

  /* The switch, the way a person flips it. */
  await page.getByRole('button', { name: '设置' }).first().click();
  const settings = page.getByRole('dialog');
  await settings.waitFor({ timeout: 20000 });
  await settings.getByLabel('把值画成形状').click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(2000);

  const on = (await lines()).join(' | ');
  check('打开后优先级只剩 #A', on.includes('#A') && !on.includes('[#A]'), on);
  check('打开后标签只剩名字', on.includes('方法') && !on.includes(':方法:'), on);
  check('打开后时间戳说成一句话', on.includes('2026年9月21日 周一 09:12'), on);
  check('打开后计划行说的是「计划 …」', /计划 9月21日/u.test(on) && !on.includes('SCHEDULED:'), on);
  check('打开后属性抽屉是元数据', on.includes('SINCE') && on.includes('2019') && !on.includes(':PROPERTIES:'), on);

  const after = readFileSync(notePath, 'utf8');
  check('文件一个字节都没变', after === before, after.slice(0, 120));

  /* And back off, because a setting that cannot be unset is not a choice. */
  await page.getByRole('button', { name: '设置' }).first().click();
  await settings.waitFor({ timeout: 20000 });
  await settings.getByLabel('把值画成形状').click();
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  const back = (await lines()).join(' | ');
  check('关回去之后又是文件里写的', back.includes('[#A]') && back.includes('SCHEDULED:'), back);
} finally {
  await application.close();
}

if (failures.length > 0) {
  throw new Error(`画成形状这个开关有 ${failures.length} 条不成立：${failures.join('；')}`);
}

console.log('开关在真打包应用里也成立：打开是意思，关上是写法，文件一个字节都不动。');
