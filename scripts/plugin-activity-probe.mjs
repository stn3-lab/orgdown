#!/usr/bin/env node
/**
 * A plugin can read the machine's own record (`B4`, `ADR-0244`).
 *
 * `ADR-0152` made the shell write down what was in front and whether the machine
 * was left alone, and the application reads that back to offer stretches to
 * confirm. What it could not do was hand the record to a plugin — the one place
 * where a day of machine-recorded time could become text — so the record was
 * readable by this application and by nobody else.
 *
 * The claim is one sentence: **a plugin that declares `activity:read` is handed
 * today's record, and what it makes of it is written through the application's
 * own journal writer**. It drives the packaged application against a workspace
 * built for it, with the repository's own example plugin really installed and
 * really run, and measures the three edges that would be invisible otherwise:
 *
 * * the settings screen names the permission in the interface's language, not
 *   as `activity:read`;
 * * the digest that lands in the journal is built from **today's** samples —
 *   the workspace also holds a record for another day, which must not appear;
 * * the entry is written by the application (`ADR-0036`: the plugin proposes).
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/plugin-activity-probe.mjs
 * ```
 */

import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

const workspace = join(tmpdir(), 'orgdown-plugin-activity');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const ID = 'activity-digest';
const OTHER_DAY = '1999-01-01';

rmSync(workspace, { recursive: true, force: true });
cpSync(join(repo, 'packages/orgdown-fixtures/workspaces/demo'), workspace, { recursive: true });
mkdirSync(join(workspace, '.orgdown/activity'), { recursive: true });
mkdirSync(join(workspace, '.orgdown/plugins'), { recursive: true });

/**
 * The local day, computed the way the host computes it.
 *
 * Not `toISOString().slice(0, 10)`: that is the UTC day, and the whole point of
 * `ADR-0007` is that the user's day is the one being recorded.
 */
const today = (() => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
})();

/** A local moment, so the digest's clocks read the same wherever this runs. */
const at = (hour, minute) => {
  const moment = new Date();
  moment.setHours(hour, minute, 0, 0);
  return moment.toISOString();
};

/*
 * Today: two sittings in two applications, five minutes apart inside each — the
 * shape the shell's five-minute heartbeat really produces.
 */
writeFileSync(
  join(workspace, '.orgdown/activity', `${today}.jsonl`),
  [
    JSON.stringify({ at: at(9, 0), app: 'com.apple.dt.Xcode', idle: false }),
    JSON.stringify({ at: at(9, 5), app: 'com.apple.dt.Xcode', idle: false }),
    JSON.stringify({ at: at(11, 0), app: 'com.apple.Safari', idle: false }),
    JSON.stringify({ at: at(11, 5), app: 'com.apple.Safari', idle: false }),
    '',
  ].join('\n'),
);
/* Another day, which the plugin must not be able to see. */
writeFileSync(
  join(workspace, '.orgdown/activity', `${OTHER_DAY}.jsonl`),
  JSON.stringify({ at: `${OTHER_DAY}T09:00:00.000Z`, app: 'com.example.decoy', idle: false }),
);

cpSync(join(repo, 'examples', ID), join(workspace, '.orgdown/plugins', ID), { recursive: true });
writeFileSync(
  join(workspace, '.orgdown/plugins.json'),
  `${JSON.stringify({ version: 1, enabled: [ID] }, null, 2)}\n`,
);

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-plugin-activity-userdata') },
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

  /*
   * The permission is a sentence, not a word from the contract (`ADR-0244`):
   * this is the screen somebody decides trust from.
   */
  const label = section.getByText('读取这台机器记下的时段');
  await label.waitFor({ timeout: 15000 });
  if ((await section.getByText('activity:read', { exact: true }).count()) > 0) {
    throw new Error('设置里写的是 activity:read，而不是那句话');
  }

  await section.getByRole('button', { name: '运行', exact: true }).click();
  await page.waitForTimeout(8000);

  /*
   * What the application wrote. Read from the workspace rather than from the
   * screen: the claim is about the file, and the file is where a plugin's
   * proposal does or does not become text.
   */
  const written = [];
  for (const folder of readdirSync(workspace)) {
    const path = join(workspace, folder);
    if (folder === 'notes' || folder === 'journal') {
      const walk = (directory) => {
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
          const child = join(directory, entry.name);
          if (entry.isDirectory()) {
            walk(child);
          } else if (entry.name.endsWith('.org')) {
            written.push([child, readFileSync(child, 'utf8')]);
          }
        }
      };
      walk(path);
    }
  }

  const digest = written.find(([, text]) => text.includes('机器记下的时段'));
  if (digest === undefined) {
    throw new Error(`工作区里没有那条时段记录，读到的文件：${written.map(([path]) => path).join('、')}`);
  }

  const [, text] = digest;
  if (!text.includes(`机器记下的时段（${today}`)) {
    throw new Error(`记录不是今天的（${today}）：\n${text}`);
  }
  for (const wanted of ['09:00–09:05 com.apple.dt.Xcode', '11:00–11:05 com.apple.Safari']) {
    if (!text.includes(wanted)) {
      throw new Error(`记录里没有「${wanted}」：\n${text}`);
    }
  }
  if (text.includes('decoy')) {
    throw new Error(`插件看到了另一天的记录：\n${text}`);
  }

  console.log(`设置里写着：读取这台机器记下的时段（不是 activity:read）`);
  console.log(`按下运行之后，应用写进 ${digest[0].replace(`${workspace}/`, '')}：`);
  console.log(
    `  ${(text.split('\n').find((line) => line.includes('机器记下的时段')) ?? '').trim()}`,
  );
  console.log(`另一天（${OTHER_DAY}）的记录没有被读到。`);
} finally {
  await application.close();
}
