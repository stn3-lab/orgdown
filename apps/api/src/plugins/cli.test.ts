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
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
