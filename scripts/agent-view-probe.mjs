#!/usr/bin/env node
/**
 * What a large workspace puts in front of the agent (`F-IA-003`, `ADR-0176`).
 *
 * "Ask the user's own agent which of these is about it" needs a list, and a
 * workspace does not fit in a prompt. The list used to be the front of the index
 * — the entries first and the notes after them — so a workspace with more than
 * the cap in entries sent **no note at all**: the curated layer disappeared from
 * the question exactly when the workspace got big enough to need it.
 *
 * It drives the **packaged** application (the dev server has no agent bridge),
 * against a workspace built to be past that cap, and reads the stand-in agent's
 * log to answer one question: did the note reach it?
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/agent-view-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-agent-view-ws');
const stubDirectory = join(tmpdir(), 'orgdown-agent-view-stub');
const callLog = join(stubDirectory, 'calls.log');
const app = join(
  repo,
  'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown',
);

/** How many entries the workspace holds: past the index's budget of 200. */
const ENTRIES = 210;

/** The note the question is really about, whose words the question does not use. */
const NOTE_TITLE = '间隔重复';

/**
 * One bucket file, in the format the journal writes (`ADR-0007`).
 *
 * @param day - The bucket's day.
 * @param from - First entry number in this file.
 * @param count - How many entries it holds.
 * @returns The file's contents.
 */
const bucket = (day, from, count) =>
  [
    `#+TITLE: ${day}`,
    '',
    `* ${day} Monday`,
    ...Array.from({ length: count }, (_, index) => {
      const number = from + index;
      return [
        `** 09:${String(number % 60).padStart(2, '0')} 第 ${number} 条日常记录`,
        '  :PROPERTIES:',
        `  :ID: bulk-${number}`,
        `  :CREATED: ${day}T01:00:00.000Z`,
        `  :UPDATED: ${day}T01:00:00.000Z`,
        '  :END:',
        '  今天的一点记录，写的是别的事情。',
        '',
      ].join('\n');
    }),
    '',
  ].join('\n');

const days = ['2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31'];
rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });
mkdirSync(join(workspace, 'journal', '2026'), { recursive: true });
days.forEach((day, index) => {
  const from = Math.round((ENTRIES / days.length) * index);
  const to = index === days.length - 1 ? ENTRIES : Math.round((ENTRIES / days.length) * (index + 1));
  writeFileSync(join(workspace, 'journal', '2026', `${day}.org`), bucket(day, from, to - from));
});
writeFileSync(
  join(workspace, 'notes', `${NOTE_TITLE}.org`),
  `#+TITLE: ${NOTE_TITLE}\n\n忘记不是失败，是间隔本身在起作用。它回答的是"怎么才能不忘"。\n`,
);

/*
 * The stand-in agent: the bridge finds one by looking for its command on `PATH`
 * (`apps/api/src/agents/detect.ts`), reads the prompt on standard input and
 * takes standard output as the answer. It writes down whether the note arrived,
 * and answers with a ranking the reader accepts.
 */
mkdirSync(stubDirectory, { recursive: true });
writeFileSync(
  join(stubDirectory, 'codex'),
  [
    '#!/usr/bin/env node',
    "const { appendFileSync, readFileSync } = require('node:fs');",
    'const prompt = readFileSync(0, "utf8");',
    `appendFileSync(${JSON.stringify(callLog)}, \`\${prompt.includes(${JSON.stringify(NOTE_TITLE)}) ? 'note-sent' : 'no-note'} \${prompt.length}\\n\`);`,
    'process.stdout.write("1. 讲的就是同一件事");',
    '',
  ].join('\n'),
);
chmodSync(join(stubDirectory, 'codex'), 0o755);
rmSync(callLog, { force: true });

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: {
    ...process.env,
    PATH: `${stubDirectory}:${process.env.PATH ?? ''}`,
    ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-agent-view-userdata'),
  },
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
  await page.goto('http://127.0.0.1:4317/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // The search is a mode, not a field that is always there (`F-OE-014`).
  await page.getByRole('button', { name: '搜索' }).click();
  const box = page.getByLabel('搜索工作区');
  await box.waitFor({ timeout: 30000 });
  // A question nothing spells: the phrase appears in no document, which is
  // exactly when the reader is asked instead of the scan.
  await box.click();
  await page.keyboard.type('怎么才能不忘');

  const button = page.getByRole('button', { name: '让 agent 按意思找找看' });
  await button.waitFor({ timeout: 30000 });
  await button.click();
  await page.waitForTimeout(6000);

  const calls = readFileSync(callLog, 'utf8').trim().split('\n');
  const last = calls[calls.length - 1] ?? '';
  if (!last.startsWith('note-sent')) {
    throw new Error(`agent 收到的提示里没有那篇笔记：${calls.join(' | ')}`);
  }
  await page.getByText('按意思找到 1 条').waitFor({ timeout: 30000 });

  console.log(`${ENTRIES} 条记录 + 1 篇笔记：agent 收到 ${last.split(' ')[1]} 字符的提示`);
  console.log('那一篇笔记在提示里（条目再多也不会把笔记挤出预算）');
  console.log('界面按 agent 的排名显示：按意思找到 1 条');
} finally {
  await application.close();
}
