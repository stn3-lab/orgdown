import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  findPlugin,
  listPlugins,
  PLUGINS_DIRECTORY,
  PLUGINS_FILE,
  readEnabledPlugins,
  writeEnabledPlugins,
} from './registry.ts';

/**
 * Builds a workspace with one installed plugin.
 * @param t - Test context, used to clean up afterwards.
 * @param permissions - What the plugin asks for.
 * @returns The workspace path.
 */
const workspaceWithPlugin = (
  t: { after: (fn: () => void) => void },
  permissions: readonly string[] = ['workspace:read'],
): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-plugins-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY, 'orgdown-srs'), { recursive: true });
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      description: '把该复习的东西挑出来',
      command: 'node',
      args: ['plugin.mjs'],
      permissions,
    }),
  );
  return root;
};

test('the list comes from what is installed, and says what each wants', async (t) => {
  const root = workspaceWithPlugin(t, ['workspace:read', 'workspace:write']);

  const plugins = await listPlugins(root);
  assert.equal(plugins.length, 1);
  assert.deepEqual(plugins[0], {
    id: 'orgdown-srs',
    name: '间隔重复',
    version: '1.0.0',
    description: '把该复习的东西挑出来',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read', 'workspace:write'],
    triggers: [],
    enabled: false,
    // Nothing configured yet, and the path a row shows (`ADR-0125` §5.2).
    config: {},
    configFile: '.orgdown/plugins/orgdown-srs/config.json',
    // Not a scheduled plugin, so there is no turn to have had (`ADR-0136`).
    lastRun: null,
    lastRunFile: '.orgdown/plugins/orgdown-srs/last-run',
    schedule: null,
    // It declares no `engines`, so it matches whatever runs it (`ADR-0143`).
    engines: null,
    compatible: true,
  });
});

test('a plugin written for another version is listed, and is not enabled', async (t) => {
  const root = workspaceWithPlugin(t, ['workspace:read']);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      permissions: ['workspace:read'],
      engines: { orgdown: '>=2.0.0' },
    }),
  );
  await writeEnabledPlugins(root, ['orgdown-srs']);

  const [plugin] = await listPlugins(root, '0.1.0');

  /*
   * Three facts, and all three have to hold: it is **listed** (the user
   * installed it and needs to see why it does nothing), it is **not enabled**
   * (nothing will ask it, `ADR-0065`), and the user's own decision is **still in
   * the file** — an upgrade that makes it compatible again brings it back
   * without anybody clicking twice (`ADR-0143`).
   */
  assert.equal(plugin?.compatible, false);
  assert.match(plugin?.incompatibleReason ?? '', />=2\.0\.0/u);
  assert.equal(plugin?.enabled, false);
  assert.deepEqual(await readEnabledPlugins(root), ['orgdown-srs']);
});

test('a plugin whose requirement this version satisfies is asked as usual', async (t) => {
  const root = workspaceWithPlugin(t, ['workspace:read']);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      permissions: ['workspace:read'],
      // The shape `ADR-0003`'s manifest example has always had.
      engines: { orgdown: '>=0.1' },
    }),
  );
  await writeEnabledPlugins(root, ['orgdown-srs']);

  const [plugin] = await listPlugins(root, '0.1.0');
  assert.equal(plugin?.compatible, true);
  assert.equal(plugin?.enabled, true);
  assert.equal(plugin?.incompatibleReason, undefined);
});

test('a range nobody can read keeps the plugin out, and says so', async (t) => {
  const root = workspaceWithPlugin(t, ['workspace:read']);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      permissions: ['workspace:read'],
      engines: { orgdown: 'the newest one' },
    }),
  );

  const [plugin] = await listPlugins(root, '0.1.0');
  assert.equal(plugin?.compatible, false);
  assert.match(plugin?.incompatibleReason ?? '', /读不懂/u);
});

test('a folder a plugin cannot be read from is skipped, not listed as broken', async (t) => {
  const root = workspaceWithPlugin(t);
  mkdirSync(join(root, PLUGINS_DIRECTORY, 'half-written'), { recursive: true });
  writeFileSync(join(root, PLUGINS_DIRECTORY, 'half-written', 'plugin.json'), '{ not json');
  // A folder with no manifest at all is not a plugin either.
  mkdirSync(join(root, PLUGINS_DIRECTORY, 'notes-about-plugins'), { recursive: true });

  assert.deepEqual((await listPlugins(root)).map((plugin) => plugin.id), ['orgdown-srs']);
});

test('what the user turned on travels with the workspace', async (t) => {
  const root = workspaceWithPlugin(t);

  assert.deepEqual(await readEnabledPlugins(root), []);
  await writeEnabledPlugins(root, ['orgdown-srs']);

  assert.deepEqual(await readEnabledPlugins(root), ['orgdown-srs']);
  assert.equal((await findPlugin(root, 'orgdown-srs'))?.enabled, true);
  assert.match(
    await (await import('node:fs/promises')).readFile(join(root, PLUGINS_FILE), 'utf8'),
    /"version": 1/u,
  );
});

test('a settings file somebody edited means nothing is on', async (t) => {
  const root = workspaceWithPlugin(t);
  writeFileSync(join(root, PLUGINS_FILE), '{ not json');
  assert.deepEqual(await readEnabledPlugins(root), []);

  writeFileSync(join(root, PLUGINS_FILE), JSON.stringify({ version: 1, enabled: 'yes' }));
  assert.deepEqual(await readEnabledPlugins(root), []);
});

test('a workspace that is not there has no plugins', async () => {
  assert.deepEqual(await listPlugins(null), []);
  assert.deepEqual(await readEnabledPlugins(null), []);
  assert.equal(await findPlugin(null, 'orgdown-srs'), null);
});
