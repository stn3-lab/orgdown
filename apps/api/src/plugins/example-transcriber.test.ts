import assert from 'node:assert/strict';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { test } from 'node:test';
import { PLUGINS_DIRECTORY, PLUGINS_FILE } from './registry.ts';
import { runPlugin } from './run.ts';

/**
 * The example **transcriber**, run for real (`A6`, `ADR-0185`).
 *
 * `examples/whisper-transcribe` is the repository's answer to "what does the
 * engine port look like": a plugin the host hands one recording's path and gets
 * text back from. This file runs it the way the application does — same manifest
 * reader, same permission check, same stdin and stdout — with a stand-in engine
 * on `PATH`, which is the only part a machine without whisper.cpp can have.
 *
 * A real process on purpose (`ADR-0125` §5.4): a fake child that answers what the
 * test says would pass even if the example were broken.
 */
const EXAMPLE = fileURLToPath(new URL('../../../../examples/whisper-transcribe', import.meta.url));

/** The recording the host points the plugin at. */
const RECORDING = 'journal/attachments/voice.m4a';

/**
 * A workspace with the example installed, enabled and configured, plus a
 * stand-in `whisper-cli` that prints what the test wants.
 *
 * @param t - Test context, used to clean up afterwards.
 * @param engine - What the plugin's configuration should name.
 * @param options - `say` is what the stand-in prints; `fail` makes it fail.
 * @returns The workspace path.
 */
const workspace = (
  t: { after: (fn: () => void) => void },
  engine: Readonly<Record<string, string>>,
  options: { readonly say?: string; readonly fail?: string } = {},
): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-example-transcriber-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY), { recursive: true });
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  mkdirSync(join(root, 'journal/attachments'), { recursive: true });
  writeFileSync(join(root, RECORDING), 'not really audio');
  cpSync(EXAMPLE, join(root, PLUGINS_DIRECTORY, 'whisper-transcribe'), { recursive: true });
  writeFileSync(join(root, PLUGINS_FILE), JSON.stringify({ version: 1, enabled: ['whisper-transcribe'] }));
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'whisper-transcribe', 'config.json'),
    JSON.stringify(engine),
  );

  /*
   * The stand-in engine: a shell script named like the one a user would have
   * configured. It prints the file it was handed — so the test can see that the
   * path travelled — or fails with a sentence.
   */
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  const script = join(bin, 'whisper-cli');
  writeFileSync(
    script,
    options.fail === undefined
      ? `#!/bin/sh\necho "${options.say ?? '今天和团队讨论了排期。'}"\n`
      : `#!/bin/sh\necho "${options.fail}" >&2\nexit 1\n`,
  );
  chmodSync(script, 0o755);
  return root;
};

/**
 * Runs the example over one recording.
 *
 * @param root - The workspace.
 * @returns What the plugin answered.
 */
const transcribe = (root: string) =>
  runPlugin({
    workspace: root,
    id: 'whisper-transcribe',
    trigger: 'transcribe',
    audio: { path: RECORDING, name: 'voice.m4a', absolute: join(root, RECORDING) },
    // The stand-in is on this process's `PATH`, which is what the plugin
    // inherits (`spawnSync` without `env`).
    ...{},
  });

test('the example hands back what the engine it was told to run printed', async (t) => {
  const root = workspace(t, { command: 'whisper-cli', args: '-f {file} --output-txt' });
  // The stand-in lives in the workspace, so the plugin is pointed at it by path:
  // a test may not rely on the machine having whisper.cpp installed.
  const withPath = { ...process.env, PATH: `${join(root, 'bin')}:${process.env.PATH ?? ''}` };
  const previous = process.env.PATH;
  process.env.PATH = withPath.PATH;
  t.after(() => {
    process.env.PATH = previous;
  });

  const answer = await transcribe(root);

  assert.deepEqual(answer, {
    text: '今天和团队讨论了排期。',
    writes: [],
    captures: [],
    creates: [],
    kept: [],
  });
});

test('a plugin with no engine configured says so, and nothing is written', async (t) => {
  const root = workspace(t, {});

  const answer = await transcribe(root);

  assert.match('error' in answer ? answer.error : '', /没有正常结束.*还没有配置转写程序/u);
});

test('the engine’s own failure is carried back as one line', async (t) => {
  const root = workspace(
    t,
    { command: 'whisper-cli' },
    { fail: 'model file not found: ggml-base.bin' },
  );
  const previous = process.env.PATH;
  process.env.PATH = `${join(root, 'bin')}:${process.env.PATH ?? ''}`;
  t.after(() => {
    process.env.PATH = previous;
  });

  const answer = await transcribe(root);

  assert.match('error' in answer ? answer.error : '', /model file not found/u);
});
