#!/usr/bin/env node
/**
 * What a plugin has produced, and where it went (`C1`, `ADR-0246`).
 *
 * `ADR-0140` let a plugin create a file and `ADR-0150` gave the application a
 * memory of **which** paths it created, so it can refresh those instead of
 * asking about them. The memory was invisible: the only place a produced path
 * ever appeared was the sentence after a run, which the next thing you did
 * replaced. "Where did that file go" had no answer a minute later.
 *
 * The claim is one sentence: **a run that produces a file leaves that file
 * visible in the settings row, without reloading anything**. It drives the
 * packaged application against a workspace built for it, with the repository's
 * own example plugin installed, configured to produce (`save`), and really run.
 *
 * It measures the two halves that would be invisible otherwise:
 *
 * * the file is written where the plugin asked (`journal/attachments/字数.md`)
 *   and the workspace's produced-files memory names it;
 * * the row says so, as a list, **in the same session** — the memory is read
 *   again after a run rather than only when the section opens.
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/plugin-produced-probe.mjs
 * ```
 */

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { passWelcome } from './lib/welcome.mjs';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-plugin-produced');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const ID = 'word-count';
const NAME = '字数统计';
const NOTE = 'notes/技术调研.org';
const PRODUCED = 'journal/attachments/字数.md';

rmSync(workspace, { recursive: true, force: true });
cpSync(join(repo, 'packages/orgdown-fixtures/workspaces/demo'), workspace, { recursive: true });
mkdirSync(join(workspace, '.orgdown/plugins'), { recursive: true });
cpSync(join(repo, 'examples', ID), join(workspace, '.orgdown/plugins', ID), { recursive: true });
/* `save` is what makes this plugin produce a file (its own README says so). */
writeFileSync(
  join(workspace, '.orgdown/plugins', ID, 'config.json'),
  `${JSON.stringify({ unit: '个字', save: 'journal/attachments' }, null, 2)}\n`,
);
writeFileSync(
  join(workspace, '.orgdown/plugins.json'),
  `${JSON.stringify({ version: 1, enabled: [ID] }, null, 2)}\n`,
);
rmSync(join(workspace, PRODUCED), { force: true });

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-plugin-produced-userdata') },
});

try {
  const page = await (async () => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const found = application
        .windows()
        .find((candidate) => !candidate.url().includes('capture='));
      if (found !== undefined) {
        return found;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('the window never appeared');
  })();

  await page.waitForTimeout(5000);
  await passWelcome(page);
  /* Settings shows one section at a time (`ADR-0279`). */
  await page.getByRole('button', { name: '设置' }).first().click();
  await page
    .getByRole('navigation', { name: '设置分节' })
    .getByRole('button', { name: '插件' })
    .click();
  const section = page.getByRole('region', { name: '插件' });
  await section.waitFor({ timeout: 30000 });

  /* Before the run: nothing has been produced, and the row says nothing about it. */
  if ((await section.getByText(/它产出过的文件/u).count()) > 0) {
    throw new Error('还没跑过，行里就已经写着产出过的文件了');
  }

  await section.getByLabel(`${NAME} 要读的文件`).fill(NOTE);
  await section.getByRole('button', { name: '运行', exact: true }).click();
  await page.waitForTimeout(8000);

  if (!existsSync(join(workspace, PRODUCED))) {
    throw new Error(`插件说它产出了文件，但 ${PRODUCED} 不在`);
  }

  const remembered = JSON.parse(
    readFileSync(join(workspace, '.orgdown/plugins', ID, 'produced.json'), 'utf8'),
  );
  if (!Array.isArray(remembered) || !remembered.includes(PRODUCED)) {
    throw new Error(`工作区没记住这个产出物：${JSON.stringify(remembered)}`);
  }

  /*
   * The screen, without a reload: the memory is read again after a run, so the
   * list a person is looking at includes what the run just wrote.
   */
  await section.getByText('它产出过的文件（1）').waitFor({ timeout: 15000 });
  const listed = section.getByText(PRODUCED, { exact: true });
  await listed.waitFor({ timeout: 15000 });

  console.log(`按下运行之后，${PRODUCED} 出现在工作区里，也被记在 produced.json 里。`);
  console.log(`同一屏、没有刷新，那一行写着：它产出过的文件（1）`);
  console.log(`  ${(await listed.innerText()).trim()}`);
} finally {
  await application.close();
}
