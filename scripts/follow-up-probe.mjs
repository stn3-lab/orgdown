#!/usr/bin/env node
/**
 * A follow-up searches for itself (`F-IA-003`, `B5`, `ADR-0177`).
 *
 * The card's 「继续问」 input used to be answered from the first question's
 * material forever: 「那技术调研报告呢？」 was answered from the documents about
 * what the *first* question found, so a conversation that moved on could not see
 * what it moved to.
 *
 * It drives the **packaged** application (the dev server has no agent bridge)
 * against a copy of the demo workspace, asks one question in the dock and then a
 * follow-up naming another subject through the card's own input, and reads a
 * stand-in agent's log to see whether the second question's material carried the
 * document it names.
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/follow-up-probe.mjs
 * ```
 */

import { createRequire } from 'node:module';
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(fileURLToPath(import.meta.url), '..', '..');
const play = createRequire(import.meta.url);
const { _electron: electron } = play(
  join(repo, 'node_modules', '.pnpm', 'playwright@1.53.0', 'node_modules', 'playwright'),
);

const workspace = join(tmpdir(), 'orgdown-follow-up-ws');
const stubDirectory = join(tmpdir(), 'orgdown-follow-up-stub');
const callLog = join(stubDirectory, 'calls.log');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** The first question, and a subject the demo workspace writes about. */
const FIRST = '读书';
/** The follow-up: a note the first question never retrieved. */
const FOLLOW_UP = '那技术调研报告呢？';
/**
 * A line from that note's **body**.
 *
 * The follow-up's own question says 「技术调研报告」, so a check for the title
 * would be true whether or not the document was ever sent.
 */
const BODY_LINE = '把"试一周"的结果补进来';

rmSync(workspace, { recursive: true, force: true });
mkdirSync(workspace, { recursive: true });
cpSync(join(repo, 'packages/orgdown-fixtures/workspaces/demo'), workspace, { recursive: true });

// The stand-in agent the bridge finds on `PATH` (`apps/api/src/agents/detect.ts`).
mkdirSync(stubDirectory, { recursive: true });
writeFileSync(
  join(stubDirectory, 'codex'),
  [
    '#!/usr/bin/env node',
    "const { appendFileSync, readFileSync } = require('node:fs');",
    'const prompt = readFileSync(0, "utf8");',
    `const sent = prompt.includes(${JSON.stringify(BODY_LINE)});`,
    `appendFileSync(${JSON.stringify(callLog)}, \`${'${sent ? "has-note-body" : "no-note-body"}'}\\n\`);`,
    'process.stdout.write("材料里说的是这一条 [1]。");',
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
    ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-follow-up-userdata'),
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

  /** What the agent was sent, one entry per call, in call order. */
  const calls = () =>
    readFileSync(callLog, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');

  await page.waitForTimeout(5000);
  await page.goto('http://127.0.0.1:4317/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // The dock lives in the rail.
  await page.getByRole('button', { name: /对话/u }).click();
  const composer = page.getByLabel('对工作区说话');
  await composer.waitFor({ timeout: 30000 });

  await composer.click();
  await page.keyboard.type(FIRST);
  await page.getByLabel('发送').click();
  await page.waitForTimeout(4000);
  if (calls()[0] !== 'no-note-body') {
    throw new Error(`第一问不该带那篇文稿：${calls().join(' | ')}`);
  }

  const card = page.getByRole('region', { name: '问答' });
  const firstMaterial = (
    await card.innerText()
  )
    .split('\n')
    .filter((line) => /^\[\d+\]/u.test(line.trim()));

  // The card's own input, which is the path that used to be frozen.
  const followUpBox = page.getByLabel('继续问');
  await followUpBox.click();
  await page.keyboard.type(FOLLOW_UP);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(4000);

  if (calls()[1] !== 'has-note-body') {
    throw new Error(
      `追问没有重新检索：agent 收到的材料里没有那篇文稿（${calls().join(' | ')}）`,
    );
  }

  await card.getByText(/这一问又找了 \d+ 篇/u).waitFor({ timeout: 30000 });
  const sources = await card.innerText();
  if (!sources.includes('技术调研报告')) {
    throw new Error(`第二问的材料列表里没有它：\n${sources}`);
  }

  console.log(`第一问「${FIRST}」的材料：${firstMaterial.join(' / ')}`);
  console.log(`追问「${FOLLOW_UP}」之后，agent 收到的材料里有那篇文稿的正文`);
  console.log(
    '卡片说明了材料的变化：' +
      (sources.split('\n').find((line) => line.includes('这一问又找了')) ?? ''),
  );
} finally {
  await application.close();
}
