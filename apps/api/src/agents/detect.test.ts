import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultSearchPath,
  findExecutable,
  resolveAgentExecutable,
  resolveDefaultAgent,
} from './detect.ts';
import type { AgentDefinition } from './types.ts';

/**
 * Builds a `PATH` directory holding the named executables.
 * @param names - Executable names to create.
 * @returns The directory, to be removed by the caller.
 */
const pathWith = (...names: readonly string[]): string => {
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-path-'));
  for (const name of names) {
    const file = join(directory, name);
    writeFileSync(file, '#!/bin/sh\nexit 0\n');
    chmodSync(file, 0o755);
  }
  return directory;
};

/** A definition with nothing but the fields under test. */
const definitionOf = (fields: Partial<AgentDefinition> & { id: string }): AgentDefinition => ({
  label: fields.id,
  command: fields.id,
  args: ['{prompt}'],
  ...fields,
});

test('finds an executable that is on PATH', () => {
  // `node` is running this test, so it is on PATH by definition.
  assert.notEqual(findExecutable('node'), null);
});

test('reports something that is not installed', () => {
  assert.equal(findExecutable('orgdown-definitely-not-installed'), null);
});

test('ignores empty PATH entries', () => {
  assert.notEqual(findExecutable('node', `:${process.env.PATH ?? ''}`), null);
});

test('returns null for an empty PATH', () => {
  assert.equal(findExecutable('node', ''), null);
});

test('looks for a platform extension on Windows', () => {
  // No fixtures needed: the point is that the search space is different there.
  assert.equal(findExecutable('node', '/nowhere', 'win32'), null);
});

test('searches where a shell would have found an agent, not only where an app looks', () => {
  const path = defaultSearchPath({ PATH: '/usr/bin' }, '/home/user', 'darwin');

  // A GUI-launched bridge inherits neither of these.
  assert.ok(path.split(':').includes('/home/user/.local/bin'));
  assert.ok(path.split(':').includes('/opt/homebrew/bin'));
  assert.equal(path.split(':')[0], '/usr/bin');
});

test('leaves the system prefixes off Windows', () => {
  const path = defaultSearchPath({ PATH: 'C:\\Windows' }, 'C:\\Users\\user', 'win32');

  assert.equal(path.includes('homebrew'), false);
  assert.equal(path.includes('/usr/local/bin'), false);
});

test('lets the explicit npm prefix outrank the conventional ones', () => {
  const path = defaultSearchPath(
    { PATH: '/usr/bin', NPM_CONFIG_PREFIX: '/opt/npm' },
    '/home/user',
    'darwin',
  );

  assert.deepEqual(path.split(':').slice(0, 2), ['/usr/bin', '/opt/npm/bin']);
});

test('finds the Node installs a version manager keeps out of PATH', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'orgdown-home-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const bin = join(home, '.nvm', 'versions', 'node', 'v22.1.0', 'bin');
  mkdirSync(bin, { recursive: true });

  const path = defaultSearchPath({ PATH: '/usr/bin' }, home, 'darwin');

  assert.ok(path.split(':').includes(bin));
});

test('drops empty and repeated PATH entries', () => {
  const path = defaultSearchPath(
    { PATH: '/usr/bin::/usr/bin' },
    '/home/user',
    'darwin',
  ).split(':');

  assert.equal(path.includes(''), false);
  assert.equal(path.filter((entry) => entry === '/usr/bin').length, 1);
});

test('falls back to a fork that speaks the same CLI', (t) => {
  const directory = pathWith('openclaude');
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const resolved = resolveAgentExecutable(
    definitionOf({ id: 'claude', command: 'claude', fallbackCommands: ['openclaude'] }),
    directory,
  );

  assert.equal(resolved, join(directory, 'openclaude'));
});

test('prefers the original binary over its fork', (t) => {
  const directory = pathWith('claude', 'openclaude');
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const resolved = resolveAgentExecutable(
    definitionOf({ id: 'claude', command: 'claude', fallbackCommands: ['openclaude'] }),
    directory,
  );

  assert.equal(resolved, join(directory, 'claude'));
});

test('picks the first installed agent when the configured default is missing', (t) => {
  const directory = pathWith('claude');
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const chosen = resolveDefaultAgent(
    [
      definitionOf({ id: 'codex' }),
      definitionOf({ id: 'claude' }),
      definitionOf({ id: 'gemini' }),
    ],
    'codex',
    { pathValue: directory },
  );

  assert.equal(chosen, 'claude');
});

test('keeps the configured default while it is installed', (t) => {
  const directory = pathWith('codex', 'claude');
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const chosen = resolveDefaultAgent(
    [definitionOf({ id: 'codex' }), definitionOf({ id: 'claude' })],
    'claude',
    { pathValue: directory },
  );

  assert.equal(chosen, 'claude');
});

test('falls back to the configured default when nothing is installed', () => {
  const chosen = resolveDefaultAgent(
    [definitionOf({ id: 'codex' }), definitionOf({ id: 'claude' })],
    'codex',
    { pathValue: '/nowhere' },
  );

  assert.equal(chosen, 'codex');
});

test('only considers agents the caller can actually run', (t) => {
  const directory = pathWith('codex', 'claude');
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const chosen = resolveDefaultAgent(
    [definitionOf({ id: 'codex' }), definitionOf({ id: 'claude' })],
    'codex',
    { pathValue: directory, candidates: new Set(['claude']) },
  );

  assert.equal(chosen, 'claude');
});
