#!/usr/bin/env node
/**
 * Moving the whole application to another workspace (`F-OE-005` US3, `ADR-0252`).
 *
 * A person has more than one folder of notes, and the shell has remembered only
 * the last one since `ADR-0039`: moving between them meant the folder dialog
 * every time. The list and the switcher are new, and what they have to do is
 * move **everything** — the window, and the service beside it, which reads the
 * workspace for captures, plugins and publishing.
 *
 * This probe measures that on the **packaged** application with two real
 * workspaces. It opens the second one the way a person does (the same
 * application, opened on another folder — `ADR-0149` forwards it to the running
 * instance), checks the window really is showing the other folder's notes, then
 * presses 切换 in the settings and checks it moved back.
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/workspace-switch-probe.mjs
 * ```
 */

import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const userData = mkdtempSync(join(tmpdir(), 'orgdown-workspace-switch-userdata-'));

/** Two folders, each with one note a reader can recognise. */
const workspaceWith = (name, note, line) => {
  const root = mkdtempSync(join(tmpdir(), `orgdown-${name}-`));
  mkdirSync(join(root, 'notes'), { recursive: true });
  writeFileSync(join(root, 'notes', note), `#+TITLE: ${note.replace(/\.org$/u, '')}\n\n${line}\n`);
  return root;
};

const FIRST = workspaceWith('workspace-a', '甲.org', '这是第一个工作区里的一篇。');
const SECOND = workspaceWith('workspace-b', '乙.org', '这是第二个工作区里的一篇。');

const application = await electron.launch({
  executablePath: app,
  args: [FIRST],
  env: { ...process.env, ORGDOWN_USER_DATA: userData },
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

  /** The notes this window is showing, as the list writes them. */
  const notesNow = async () => {
    await page.goto(`${new URL(page.url()).origin}/notes`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    return page.locator('a[href^="/notes/"]').allInnerTexts();
  };

  const first = await notesNow();
  if (!first.some((title) => title.includes('甲'))) {
    throw new Error(`第一个工作区里没有那篇笔记：${first.join(' | ')}`);
  }

  /*
   * The second folder, opened the way a person opens one: the same application,
   * on another folder. A running instance is forwarded the path (`ADR-0149`),
   * which is also what fills the remembered list with two entries.
   */
  await new Promise((resolve) => {
    const second = spawn(app, [SECOND], {
      env: { ...process.env, ORGDOWN_USER_DATA: userData },
      stdio: 'ignore',
    });
    second.on('close', resolve);
  });
  await page.waitForTimeout(6000);

  const second = await notesNow();
  if (!second.some((title) => title.includes('乙'))) {
    throw new Error(`第二个工作区没有被打开：${second.join(' | ')}`);
  }

  /* And the settings now offer both folders, with the current one marked. */
  await page.getByRole('button', { name: '设置' }).first().click();
  const section = page.getByRole('region', { name: '设置' });
  await section.waitFor({ timeout: 15000 }).catch(() => undefined);
  const switcher = page.getByText('这个安装里用过的工作区');
  await switcher.waitFor({ timeout: 15000 });
  const rows = await page.locator('li').filter({ hasText: 'workspace-' }).allInnerTexts();
  if (rows.length < 2) {
    throw new Error(`设置里没有列出两个工作区：${rows.join(' | ')}`);
  }
  const marked = page.getByText('现在这个');
  if ((await marked.count()) !== 1) {
    throw new Error('没有把当前工作区标出来');
  }

  /* Switch back: one press moves the window and the service. */
  await page.getByRole('button', { name: '切换' }).click();
  await page.waitForTimeout(6000);
  const back = await notesNow();
  if (!back.some((title) => title.includes('甲'))) {
    throw new Error(`切换之后没有回到第一个工作区：${back.join(' | ')}`);
  }
  if (back.some((title) => title.includes('乙'))) {
    throw new Error(`切换之后还看得见另一个工作区的笔记：${back.join(' | ')}`);
  }

  const config = JSON.parse(readFileSync(join(userData, 'config.json'), 'utf8'));
  if (config.workspace !== FIRST || !config.workspaces.includes(SECOND)) {
    throw new Error(`外壳没有记住两个工作区：${JSON.stringify(config)}`);
  }

  console.log(`第一个工作区：${FIRST}（notes/甲.org）`);
  console.log(`用同一个应用打开第二个：${SECOND}（notes/乙.org）——窗口跟着换了。`);
  console.log(`设置里列出两个，当前那个标着「现在这个」。`);
  console.log(`按下「切换」之后，窗口回到第一个工作区，config.json 里两个都还在。`);
} finally {
  await application.close();
}
