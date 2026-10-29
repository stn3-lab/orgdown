#!/usr/bin/env node
/**
 * A smaller number is a smaller **request** (`F-IA-005` AC32, `ADR-0202`).
 *
 * `ADR-0201` let the reader say how many suggestions of each kind they want, and
 * applied that number where the list is built. That left the writing half
 * untouched: asking for one revisit pick still sent a request that said "at most
 * five". The panel was smaller; the question was not, and the question is the
 * part that costs money.
 *
 * The probe measures the question. It builds a workspace whose documents the
 * revisit rules will pick, hands the packaged application a stand-in `codex` that
 * writes down which number the prompt asked for, and turns the setting from 5 to
 * 1 between two presses of 「让 agent 挑一挑」. The log has to change with it.
 *
 * ```bash
 * pnpm verify                 # leaves a checked bundle behind
 * node scripts/insight-limit-probe.mjs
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

const workspace = join(tmpdir(), 'orgdown-insight-limit-ws');
const stubDirectory = join(tmpdir(), 'orgdown-insight-limit-stub');
const callLog = join(stubDirectory, 'calls.log');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');

/** Days old enough that the revisit rules consider them (`ADR-0070`: 30 days). */
const DAYS = ['2026-06-01', '2026-06-08', '2026-06-15'];

/** One bucket with one entry: untouched, unlinked, untagged, nothing left to do. */
const bucket = (day, index) =>
  [
    `#+TITLE: ${day}`,
    '',
    `* ${day} Monday`,
    `** 09:0${index} 第 ${index + 1} 条旧记录`,
    '  :PROPERTIES:',
    `  :ID: old-${index}`,
    `  :CREATED: ${day}T01:00:00.000Z`,
    `  :UPDATED: ${day}T01:00:00.000Z`,
    '  :END:',
    '  很久以前写下的一段话，没有人指向它，也没有未完成的事。',
    '',
  ].join('\n');

rmSync(workspace, { recursive: true, force: true });
mkdirSync(join(workspace, 'journal', '2026'), { recursive: true });
mkdirSync(join(workspace, 'notes'), { recursive: true });
DAYS.forEach((day, index) => {
  writeFileSync(join(workspace, 'journal', '2026', `${day}.org`), bucket(day, index));
});

/*
 * The stand-in agent writes down which number the prompt asked for and answers
 * with nothing: what is being measured is the request, not the reading of it.
 */
mkdirSync(stubDirectory, { recursive: true });
writeFileSync(
  join(stubDirectory, 'codex'),
  [
    '#!/usr/bin/env node',
    "const { appendFileSync, readFileSync } = require('node:fs');",
    'const prompt = readFileSync(0, "utf8");',
    `const asked = /最多 (\\d+) 条/.exec(prompt);`,
    `appendFileSync(${JSON.stringify(callLog)}, \`\${asked === null ? 'no-limit' : asked[1]}\\n\`);`,
    'process.stdout.write(\'{"picks":[]}\');',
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
    ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-insight-limit-userdata'),
  },
});

/** The number the last request asked for. */
const lastAsked = () => {
  const calls = readFileSync(callLog, 'utf8').trim().split('\n');
  return calls[calls.length - 1] ?? '';
};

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

  const setRevisits = async (label) => {
    /*
     * The workspace page, not `/`: a device that has not been welcomed opens the
     * welcome there, and this probe is about the review (`ADR-0280`).
     */
    await page.goto('http://127.0.0.1:4317/timeline', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
    await page.getByRole('button', { name: '设置' }).first().click();
    /* Settings shows one section at a time (`ADR-0279`), and 洞察 lives in 智能. */
    await page
      .getByRole('navigation', { name: '设置分节' })
      .getByRole('button', { name: '智能' })
      .click();
    const row = page.getByRole('region', { name: '洞察' }).getByRole('group', {
      name: '值得重温',
      exact: true,
    });
    await row.waitFor({ timeout: 30000 });
    await row.getByRole('button', { name: label, exact: true }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  };

  const ask = async () => {
    await page.goto('http://127.0.0.1:4317/review/discover', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    const button = page.getByRole('button', { name: /让 agent 挑一挑|再挑一次/ });
    await button.waitFor({ timeout: 30000 });
    await button.click();
    await page.waitForTimeout(6000);
  };

  /* One, which is the number a person sets to stop the noise. */
  await setRevisits('1');
  await ask();
  const askedOne = lastAsked();
  if (askedOne !== '1') {
    throw new Error(`设成 1 之后，请求里写的是「最多 ${askedOne} 条」`);
  }
  console.log('设成 1 之后，发给 agent 的那一句是「最多 1 条」');

  /* And back to the ceiling, to show it is the setting talking. */
  await setRevisits('5');
  await ask();
  const askedFive = lastAsked();
  if (askedFive !== '5') {
    throw new Error(`设回 5 之后，请求里写的是「最多 ${askedFive} 条」`);
  }
  console.log('设回 5 之后，请求又变回「最多 5 条」——变小的是问题本身');
} finally {
  await application.close();
}
