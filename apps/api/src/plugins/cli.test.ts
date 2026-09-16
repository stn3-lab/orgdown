/**
 * The tool that tries a plugin (`ADR-0192`), run for real.
 *
 * Every case here starts a **process**, because that is what the tool is: a
 * command a plugin author types. What it prints is the application's own
 * reading of the manifest and of the answer, so a test that only called the
 * functions underneath would not be testing the thing people use.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = resolve(here, '../../../..');
const cli = join(here, 'cli.ts');
const examples = join(repo, 'examples');

/** Runs the tool the way somebody would type it. */
const run = (args: readonly string[]) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', cwd: repo });

/** A folder holding one manifest, for the cases that are about a bad one. */
const folderWith = (manifest: string): string => {
  const folder = mkdtempSync(join(tmpdir(), 'orgdown-plugin-check-'));
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'plugin.json'), manifest);
  return folder;
};

const scratch: string[] = [];
after(() => {
  for (const folder of scratch) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** A plugin that writes down exactly what it was handed on stdin. */
const echoPlugin = (folder: string, exitCode = 0): void => {
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'echo',
      name: '回声',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      permissions: [],
    }),
  );
  writeFileSync(
    join(folder, 'plugin.mjs'),
    [
      "import { writeFileSync } from 'node:fs';",
      "let raw = '';",
      'for await (const chunk of process.stdin) { raw += chunk; }',
      'writeFileSync(process.env.ORGDOWN_TEST_ECHO ?? "/dev/null", raw);',
      `process.stdout.write('{"text":"echoed"}');`,
      `process.exit(${String(exitCode)});`,
      '',
    ].join('\n'),
  );
};

describe('the plugin tool', () => {
  it('reads a manifest and says what it found', () => {
    const result = run(['check', join(examples, 'word-count')]);

    assert.equal(result.status, 0);
    assert.match(result.stdout, /字数统计（word-count） 1\.0\.0/);
    assert.match(result.stdout, /权限：workspace:read、workspace:write/);
    assert.match(result.stdout, /触发：capture、command、schedule（day）/);
  });

  it('explains a manifest it cannot read, instead of going quiet', () => {
    /*
     * The reason is the point: a folder the host cannot read is a plugin that
     * does not appear in the settings at all, and "nothing happened" is not
     * something an author can act on.
     */
    const folder = folderWith(
      JSON.stringify({
        manifestVersion: 1,
        id: 'half',
        name: '半个',
        version: '1.0.0',
        command: 'node',
        triggers: ['capture'],
        permissions: [],
      }),
    );
    scratch.push(folder);

    const result = run(['check', folder]);

    assert.equal(result.status, 1);
    assert.match(result.stderr, /声明了 capture 就要同时声明 workspace:read/);
  });

  it('runs a plugin against a snippet and prints the answer', () => {
    const result = run(['run', join(examples, 'word-count'), '--trigger', 'command', '--text', '你好，世界']);

    assert.equal(result.status, 0);
    assert.match(result.stdout, /给它一个 command 请求/);
    assert.match(result.stdout, /它说：5 个字/);
  });

  it('hands an import over the way the dialog does', () => {
    const folder = mkdtempSync(join(tmpdir(), 'orgdown-plugin-import-'));
    scratch.push(folder);
    const csv = join(folder, 'lib.csv');
    writeFileSync(csv, 'Key,Title\nA1,一篇论文\n');

    const result = run(['run', join(examples, 'zotero-csv'), '--trigger', 'import', '--import', csv]);

    assert.equal(result.status, 0);
    // The plugin answered with an Org document, which is what an importer gives.
    assert.match(result.stdout, /它说：#\+TITLE: lib/);
  });

  it('gives up on arguments it does not understand', () => {
    const result = run([]);

    assert.equal(result.status, 2);
    assert.match(result.stderr, /用法：/);
  });
});

describe('writing the request down', () => {
  it('saves exactly what the plugin was handed, so it can be stepped through', () => {
    /*
     * `ADR-0248`: the gap `E4` named was single-step debugging, and the missing
     * piece is the input — a program that reads stdin cannot be stepped through
     * without the bytes it would have read. The claim is exact equality between
     * the file and what the plugin received, so this uses a plugin that writes
     * its own stdin somewhere and compares the two.
     */
    const plugin = mkdtempSync(join(tmpdir(), 'orgdown-plugin-echo-'));
    scratch.push(plugin);
    echoPlugin(plugin);

    const saved = join(plugin, 'request.json');
    const echoed = join(plugin, 'received.json');
    const result = spawnSync(
      process.execPath,
      [cli, 'run', plugin, '--trigger', 'command', '--save-request', saved],
      { encoding: 'utf8', cwd: repo, env: { ...process.env, ORGDOWN_TEST_ECHO: echoed } },
    );

    assert.equal(result.status, 0);
    const written = readFileSync(saved, 'utf8');
    assert.equal(written, readFileSync(echoed, 'utf8'));
    const request = JSON.parse(written) as { version: number; plugin: string; input: { trigger: string } };
    assert.equal(request.version, 1);
    assert.equal(request.plugin, 'echo');
    assert.equal(request.input.trigger, 'command');
    assert.match(result.stdout, /--inspect-brk plugin\.mjs < /u);
  });

  it('says the flag exists when the arguments do not add up', () => {
    /*
     * A tool whose one undocumented flag is the one you need is a tool nobody
     * finds it in. The usage line is what a person reads when they typed
     * something wrong.
     */
    const result = run(['run']);
    /* `2` is "the arguments did not add up", which is what a usage line answers. */
    assert.equal(result.status, 2);
    assert.match(result.stderr, /--save-request/u);
  });
});

describe('a plugin that fails', () => {
  it('leaves the request behind anyway, because that is when it is wanted', () => {
    /*
     * The author reaches for a debugger when the program misbehaves, so a tool
     * that only writes the input down on success would be missing exactly the
     * case it exists for.
     */
    const plugin = mkdtempSync(join(tmpdir(), 'orgdown-plugin-echo-'));
    scratch.push(plugin);
    echoPlugin(plugin, 1);

    const saved = join(plugin, 'request.json');
    const echoed = join(plugin, 'received.json');
    const result = spawnSync(
      process.execPath,
      [cli, 'run', plugin, '--trigger', 'command', '--save-request', saved],
      { encoding: 'utf8', cwd: repo, env: { ...process.env, ORGDOWN_TEST_ECHO: echoed } },
    );

    assert.equal(result.status, 1);
    assert.equal(readFileSync(saved, 'utf8'), readFileSync(echoed, 'utf8'));
  });
});
