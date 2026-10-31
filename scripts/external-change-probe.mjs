#!/usr/bin/env node
/**
 * Whose change is it (`F-DP-005`, `ADR-0004`, `ADR-0294`).
 *
 * The window says 「工作区在别处被改过，已经重新读取」 when the folder changed
 * under the reader. The claim is about authorship, and the fingerprint the
 * watch compares cannot see who wrote — so before `ADR-0294` every save made in
 * the application came back to the reader as somebody else's. Reproduced here
 * before the fix, on a folder of the shape an Emacs user has: opening a single
 * note produced the notice fifteen seconds later, with the note's bytes
 * unchanged, because the application had written `.orgdown/config.json`.
 *
 * The probe drives the **packaged** application over such a folder and requires
 * four things:
 *
 * 1. nothing at all → no notice;
 * 2. opening a note → no notice, although `.orgdown/` was written;
 * 3. typing a line and leaving the editor (which is how a note saves) → the
 *    file has the line, and no notice;
 * 4. writing a note from outside → the notice appears.
 *
 * ```bash
 * pnpm verify   # leaves a freshly built, checked bundle in apps/desktop/dist
 * node scripts/external-change-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-external-change');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const NOTICE = 'aside[aria-label="工作区在别处被改过"]';
const TYPED = '再加一行。';

/* An Org folder somebody has kept elsewhere: notes at the root and below it, no
 * `notes/` (`ADR-0293`). */
rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'books'), { recursive: true });
writeFileSync(join(workspace, 'linux.org'), '#+TITLE: Linux\n\n* 内核\n写了一句话。\n');
writeFileSync(join(workspace, 'books', 'thinking.org'), '#+TITLE: Thinking\n\n* 想清楚\n慢慢写。\n');

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-external-change-data') },
});

/** Fails the probe with a sentence, like every other probe. */
const require_ = (ok, text) => {
  console.log(`${ok ? ' ✓' : ' ✗'} ${text}`);
  if (!ok) {
    throw new Error(text);
  }
};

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
  await page.goto('http://127.0.0.1:4317/notes', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);
  require_(
    (await page.locator('main a[href^="/notes/"]').count()) === 2,
    '这个文件夹里的两篇在没有 notes/ 的情况下也读得到',
  );

  /** Watches the notice for a while, and reports whether it appeared. */
  const watchNotice = async (label, seconds) => {
    let shown = 0;
    let visible = false;
    const started = Date.now();
    while (Date.now() - started < seconds * 1000) {
      const now = (await page.locator(NOTICE).count()) > 0;
      if (now && !visible) {
        shown += 1;
      }
      visible = now;
      await page.waitForTimeout(250);
    }
    console.log(`  ${label}: 提示出现 ${shown} 次`);
    return shown;
  };

  require_((await watchNotice('静置 35 秒', 35)) === 0, '什么都不做时，提示不出现');

  const noteBefore = readFileSync(join(workspace, 'linux.org'), 'utf8');
  await page.locator('main a[href="/notes/linux"]').first().click({ force: true });
  await page.waitForURL('**/notes/linux', { timeout: 30_000 });
  await page.waitForTimeout(2000);
  require_(
    readFileSync(join(workspace, 'linux.org'), 'utf8') === noteBefore,
    '打开一篇不改它的文件',
  );
  require_(
    (await watchNotice('打开一篇后 30 秒', 30)) === 0,
    '打开一篇（应用会记下打开的标签）——提示不出现',
  );

  /* Leaving the editor is what saves a note (`OrgEditor`'s blur handler). */
  await page.locator('.cm-content').first().click({ force: true });
  await page.keyboard.press('End');
  await page.keyboard.type(TYPED);
  await page.locator('h1').first().click({ force: true });
  await page.waitForTimeout(1500);
  require_(
    readFileSync(join(workspace, 'linux.org'), 'utf8').includes(TYPED),
    `自己写的那一行落在了文件里（${TYPED}）`,
  );
  require_(
    (await watchNotice('自己保存后 30 秒', 30)) === 0,
    '自己保存的那一次，提示不出现',
  );

  writeFileSync(
    join(workspace, 'books', 'thinking.org'),
    '#+TITLE: Thinking\n\n* 想清楚\n在 Emacs 里加了一行。\n',
  );
  require_(
    (await watchNotice('别处改了一篇后 20 秒', 20)) > 0,
    '别人改的那一篇，提示照旧要说',
  );
} finally {
  await application.close();
}
