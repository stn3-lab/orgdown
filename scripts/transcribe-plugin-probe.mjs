#!/usr/bin/env node
/**
 * A plugin can transcribe (`A6`, `ADR-0185`).
 *
 * `ADR-0125` §4 split the transcriber in two: the *engine* is a program on this
 * machine, and the *choice* of engine is the user's. `ADR-0164` gave the choice a
 * dialog; this record gives the engine a port, so a plugin can be the thing that
 * runs it — which is what "someone else's binary and flags" needs.
 *
 * The claim is one sentence: **with nothing named in the workspace settings, the
 * recording is transcribed by a plugin**, through the same append the setting has
 * always used. It drives the packaged application against a copy of the demo
 * workspace, an example plugin that is really installed and really run, and a
 * stand-in engine that writes down the path it was handed.
 *
 * It measures the two edges that would be invisible otherwise:
 *
 * * the plugin is handed the **absolute** path (a plugin runs in its own folder,
 *   so a workspace-relative path would name nothing);
 * * **two plugins claiming the port is a refusal**, not a silent pick — the same
 *   stance the link resolver takes about two notes with one title (`ADR-0153`).
 *
 * ```bash
 * pnpm --filter @orgdown/web build
 * pnpm --filter @orgdown/desktop dist
 * node scripts/transcribe-plugin-probe.mjs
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

const workspace = join(tmpdir(), 'orgdown-transcribe-plugin');
const bin = join(tmpdir(), 'orgdown-transcribe-bin');
const callLog = join(bin, 'calls.log');
const engine = join(bin, 'whisper-cli');
const app = join(repo, 'apps/desktop/dist/mac-arm64/OrgDown.app/Contents/MacOS/OrgDown');
const recording = 'journal/attachments/voice.m4a';
/** What the stand-in engine says, and therefore what belongs in the entry. */
const SAYS = '今天和团队讨论了排期。';

rmSync(workspace, { recursive: true, force: true });
rmSync(bin, { recursive: true, force: true });
/* Start from the shipped dataset, so "was the workspace read at all" is not in
   question while this probe is about the engine port. */
cpSync(join(repo, 'packages/orgdown-fixtures/workspaces/demo'), workspace, { recursive: true });
mkdirSync(join(workspace, 'journal/attachments'), { recursive: true });
mkdirSync(join(workspace, '.orgdown/plugins'), { recursive: true });
mkdirSync(bin, { recursive: true });

/*
 * One entry whose body is a recording, and the recording itself. The bucket is a
 * **Monday** on purpose: it is the name the demo workspace's weekly layout
 * writes, so this probe is about the engine port and not about which files the
 * waterfall view reads (`ADR-0186` is that question, and
 * `scripts/day-named-journal-file-probe.mjs` is where it is measured).
 */
writeFileSync(join(workspace, 'journal/attachments/voice.m4a'), 'not really audio');
writeFileSync(
  join(workspace, 'journal/2026/2026-08-24.org'),
  [
    '#+TITLE: 2026-08-24',
    '',
    '* 2026-08-24 Monday',
    '** 09:00 说了一段话',
    '  :PROPERTIES:',
    '  :ID: voice-entry',
    '  :CREATED: 2026-08-24T01:00:00.000Z',
    '  :UPDATED: 2026-08-24T01:00:00.000Z',
    '  :END:',
    `  [[file:${recording}]]`,
    '',
  ].join('\n'),
);

/** Installs one copy of the example transcriber under the id it is given. */
const installTranscriber = (id, name) => {
  const folder = join(workspace, '.orgdown/plugins', id);
  cpSync(join(repo, 'examples/whisper-transcribe'), folder, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(folder, 'plugin.json'), 'utf8'));
  writeFileSync(
    join(folder, 'plugin.json'),
    `${JSON.stringify({ ...manifest, id, name }, null, 2)}\n`,
  );
  writeFileSync(
    join(folder, 'config.json'),
    `${JSON.stringify({ command: engine, args: '--file {file}' }, null, 2)}\n`,
  );
};

const enable = (ids) =>
  writeFileSync(
    join(workspace, '.orgdown/plugins.json'),
    `${JSON.stringify({ version: 1, enabled: ids }, null, 2)}\n`,
  );

/* The engine: writes down what it was handed, and says one sentence. */
writeFileSync(engine, `#!/bin/sh\nprintf '%s\\n' "$@" >> ${callLog}\necho "${SAYS}"\n`);
chmodSync(engine, 0o755);
rmSync(callLog, { force: true });

installTranscriber('whisper-transcribe', '本地转写（whisper）');
enable(['whisper-transcribe']);

const application = await electron.launch({
  executablePath: app,
  args: [workspace],
  env: { ...process.env, ORGDOWN_USER_DATA: join(tmpdir(), 'orgdown-transcribe-userdata') },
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

  /** What the engine was handed, one line per call, in call order. */
  const handed = () =>
    readFileSync(callLog, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');

  await page.waitForTimeout(5000);
  /*
   * `exact` matters: the entry card is itself a button, and its accessible name
   * contains the words of every action inside it.
   */
  const button = page.getByRole('button', { name: '转文字', exact: true });
  await button.waitFor({ timeout: 30000 });
  await button.click();
  await page.waitForTimeout(6000);

  const absolute = join(workspace, recording);
  if (!handed().includes(absolute)) {
    throw new Error(`引擎没有拿到录音的绝对路径：${handed().join(' | ')}`);
  }
  const written = readFileSync(join(workspace, 'journal/2026/2026-08-24.org'), 'utf8');
  if (!written.includes(`转写：${SAYS}`)) {
    throw new Error(`条目里没有那条转写：\n${written}`);
  }

  /*
   * A second plugin that can transcribe. The application must refuse rather than
   * pick one: the user installed two engines, and a whole recording filed under
   * whichever came first in a folder listing is a decision nobody made.
   */
  installTranscriber('whisper-transcribe-2', '另一个转写');
  enable(['whisper-transcribe', 'whisper-transcribe-2']);
  const before = handed().length;
  await button.click();
  await page.waitForTimeout(6000);

  const refusal = page.getByText(/个插件都能转写/u);
  await refusal.waitFor({ timeout: 30000 });
  if (handed().length !== before) {
    throw new Error(`两个插件都在的时候还是跑了引擎：${handed().join(' | ')}`);
  }

  console.log(`设置里没有写任何程序：这条转写是插件跑的（引擎收到 ${absolute}）`);
  console.log(`条目里写着：转写：${SAYS}`);
  console.log(`再装一个能转写的插件之后，应用说：${(await refusal.innerText()).trim()}`);
} finally {
  await application.close();
}
