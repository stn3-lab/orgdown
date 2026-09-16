import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandArgs, transcribeFile } from './runner.ts';

/**
 * Writes a stand-in for a transcriber.
 * @param script - Shell script body.
 * @returns The executable's path.
 */
const fakeTranscriber = (script: string): string => {
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-transcriber-'));
  const file = join(directory, 'fake-transcriber');
  writeFileSync(file, `#!/bin/sh\n${script}\n`);
  chmodSync(file, 0o755);
  return file;
};

test('expands the file placeholder', () => {
  assert.deepEqual(expandArgs(['-f', '{file}', '-l', 'zh'], '/notes/a.webm'), [
    '-f',
    '/notes/a.webm',
    '-l',
    'zh',
  ]);
});

test('runs the program and returns what it printed', async () => {
  const command = fakeTranscriber('echo "今天和团队讨论了排期。"');

  const text = await transcribeFile({ command, args: ['{file}'] });

  assert.equal(text, '今天和团队讨论了排期。');
  rmSync(join(command, '..'), { recursive: true, force: true });
});

test('passes the file to the program as an argument', async () => {
  const command = fakeTranscriber('echo "saw:$1"');

  const text = await transcribeFile({ command, args: ['/notes/voice.webm'] });

  assert.equal(text, 'saw:/notes/voice.webm');
  rmSync(join(command, '..'), { recursive: true, force: true });
});

test('reports the first line of a failure, not a stack trace', async () => {
  const command = fakeTranscriber('echo "model file not found" >&2\nexit 3');

  await assert.rejects(
    () => transcribeFile({ command, args: [] }),
    /model file not found/,
  );
  rmSync(join(command, '..'), { recursive: true, force: true });
});
