import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { APP_VERSION, hostVersionOf } from './version.ts';

/** Where this repository starts, from this file. */
const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

test('the application version is the one every package in this workspace ships', () => {
  /*
   * `APP_VERSION` is a constant because the bundled service has no
   * `package.json` to read (`ADR-0143`), and a constant that can drift silently
   * is worse than a read that fails loudly. This is the guard: bumping a release
   * without this line fails here rather than in somebody's plugin list.
   */
  const manifests = [
    'package.json',
    'apps/api/package.json',
    'apps/web/package.json',
    'apps/desktop/package.json',
    ...readdirSync(join(repository, 'packages'))
      .filter((entry) => !entry.startsWith('.'))
      .map((entry) => `packages/${entry}/package.json`),
  ];

  assert.ok(manifests.length >= 8, 'the workspace should have been found');
  for (const manifest of manifests) {
    const parsed = JSON.parse(readFileSync(join(repository, manifest), 'utf8')) as {
      readonly version?: unknown;
    };
    assert.equal(parsed.version, APP_VERSION, `${manifest} says a different version`);
  }
});

test('the shell may say which version it is, and the constant answers when nobody does', () => {
  /*
   * A shipped application knows its own version (Electron's `app.getVersion()`),
   * and that is the one a plugin's `engines` should be judged against — it is
   * what the user installed. Everything else falls back to the constant.
   */
  assert.equal(hostVersionOf({ ORGDOWN_VERSION: '0.2.0' }), '0.2.0');
  assert.equal(hostVersionOf({ ORGDOWN_VERSION: '  0.2.0  ' }), '0.2.0');
  assert.equal(hostVersionOf({}), APP_VERSION);
  assert.equal(hostVersionOf({ ORGDOWN_VERSION: '   ' }), APP_VERSION);
});
