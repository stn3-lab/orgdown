import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  readTranscriber,
  resolveTranscriber,
  TRANSCRIBER_COMMAND_VARIABLE,
} from './transcriber.ts';

test('is not configured until the user names a program', () => {
  // Nothing is guessed: a wrong program name fails where the user cannot see it.
  assert.equal(readTranscriber({}), null);
  assert.equal(readTranscriber({ [TRANSCRIBER_COMMAND_VARIABLE]: '   ' }), null);
});

test('reads the program and its default arguments', () => {
  assert.deepEqual(readTranscriber({ [TRANSCRIBER_COMMAND_VARIABLE]: 'whisper-cli' }), {
    command: 'whisper-cli',
    args: ['{file}'],
  });
});

test('accepts the arguments a particular program wants', () => {
  assert.deepEqual(
    readTranscriber({
      [TRANSCRIBER_COMMAND_VARIABLE]: 'whisper-cli',
      ORGDOWN_TRANSCRIBER_ARGS: '-f {file} --output-txt -l zh',
    }),
    { command: 'whisper-cli', args: ['-f', '{file}', '--output-txt', '-l', 'zh'] },
  );
});

/**
 * A workspace whose configuration says whatever the test wants (`ADR-0164`).
 *
 * @param t - Test context, used to clean up afterwards.
 * @param config - The configuration file's contents, or `null` for no file.
 * @returns The workspace path.
 */
const workspaceWith = (
  t: { after: (fn: () => void) => void },
  config: string | null,
): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-transcriber-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  if (config !== null) {
    writeFileSync(join(root, '.orgdown', 'config.json'), config);
  }
  return root;
};

test('the workspace setting is what somebody who installed the application can reach', async (t) => {
  /*
   * The gap this closes (`ADR-0164`): a program named only by an environment
   * variable is a program a user of the packaged application cannot name at all.
   * The workspace's own answer is read per request, so it also takes effect
   * without restarting the bridge.
   */
  const workspace = workspaceWith(
    t,
    JSON.stringify({
      version: 1,
      transcriber: { command: 'mlx_whisper', args: '{file} --language zh' },
    }),
  );

  assert.deepEqual(await resolveTranscriber({ workspace, fromEnvironment: null }), {
    engine: {
      kind: 'command',
      source: 'workspace',
      definition: { command: 'mlx_whisper', args: ['{file}', '--language', 'zh'] },
    },
    refusal: null,
  });
});

test('the workspace beats the environment, and the environment is the fallback', async (t) => {
  const chosen = workspaceWith(
    t,
    JSON.stringify({ version: 1, transcriber: { command: 'mine', args: '' } }),
  );
  const silent = workspaceWith(t, JSON.stringify({ version: 1 }));

  // A user who chose a program in the application gets that one, whatever an
  // environment variable set months ago says.
  assert.deepEqual(
    await resolveTranscriber({
      workspace: chosen,
      fromEnvironment: { command: 'from-shell', args: ['{file}'] },
    }),
    {
      engine: {
        kind: 'command',
        source: 'workspace',
        definition: { command: 'mine', args: ['{file}'] },
      },
      refusal: null,
    },
  );
  // A workspace that says nothing leaves the process's own answer standing.
  assert.deepEqual(
    await resolveTranscriber({
      workspace: silent,
      fromEnvironment: { command: 'from-shell', args: ['{file}'] },
    }),
    {
      engine: {
        kind: 'command',
        source: 'environment',
        definition: { command: 'from-shell', args: ['{file}'] },
      },
      refusal: null,
    },
  );
});

test('a program the user typed beats the shell', async (t) => {
  /*
   * The order is about how specific the act was: a program typed in the
   * application, then something set in a shell months ago (`ADR-0164`'s reason).
   */
  const chosen = workspaceWith(
    t,
    JSON.stringify({ version: 1, transcriber: { command: 'mine', args: '' } }),
  );
  const silent = workspaceWith(t, JSON.stringify({ version: 1 }));

  assert.deepEqual(
    (
      await resolveTranscriber({
        workspace: chosen,
        fromEnvironment: { command: 'from-shell', args: ['{file}'] },
      })
    ).engine,
    { kind: 'command', source: 'workspace', definition: { command: 'mine', args: ['{file}'] } },
  );
  assert.deepEqual(
    (
      await resolveTranscriber({
        workspace: silent,
        fromEnvironment: { command: 'from-shell', args: ['{file}'] },
      })
    ).engine,
    { kind: 'command', source: 'environment', definition: { command: 'from-shell', args: ['{file}'] } },
  );
});

test('a configuration nobody can read is not a transcriber', async (t) => {
  /*
   * Half a settings file — or one somebody is editing right now — must not stop
   * a recording from being transcribed by whatever else named a program. The
   * reader refuses rather than guessing (`ADR-0012` §6).
   */
  for (const config of ['{ not json', JSON.stringify({ transcriber: 'whisper' }), JSON.stringify({ transcriber: { command: '  ' } }), JSON.stringify({ transcriber: { args: '{file}' } })]) {
    const workspace = workspaceWith(t, config);
    assert.equal(
      (await resolveTranscriber({ workspace, fromEnvironment: null })).engine,
      null,
      config,
    );
  }
  // And no workspace at all is no answer either.
  assert.deepEqual(await resolveTranscriber({ workspace: null, fromEnvironment: null }), {
    engine: null,
    refusal: null,
  });
});
