import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  parsePluginConfig,
  PLUGIN_CONFIG_FILE,
  pluginConfigPath,
  readPluginConfig,
  writePluginConfig,
} from './config.ts';
import { PLUGINS_DIRECTORY } from './registry.ts';

/** A workspace with one plugin folder, and nothing configured in it. */
const workspace = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-plugin-config-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY, 'word-count'), { recursive: true });
  return root;
};

test('a configuration is one flat object of strings, numbers and booleans', () => {
  /*
   * Only the shape is checked, and only the shape a key/value editor can show
   * and the host can print. What the keys *mean* belongs to the plugin
   * (`ADR-0125` §5.2) — the host does not interpret them, and deliberately does
   * not pretend to validate them.
   */
  assert.deepEqual(parsePluginConfig({ unit: 'words', round: 2, loud: true }), {
    unit: 'words',
    round: 2,
    loud: true,
  });
  assert.deepEqual(parsePluginConfig({}), {});

  // A nested object is a structure the editor cannot show; `null` is an absent
  // key spelled two ways; a list is not a key/value pair. All refused.
  assert.equal(parsePluginConfig({ nested: { a: 1 } }), null);
  assert.equal(parsePluginConfig({ missing: null }), null);
  assert.equal(parsePluginConfig({ list: [1, 2] }), null);
  assert.equal(parsePluginConfig({ '  ': 'x' }), null);
  assert.equal(parsePluginConfig(['unit']), null);
  assert.equal(parsePluginConfig('unit'), null);
  assert.equal(parsePluginConfig(null), null);
});

test('no file is a plugin nobody configured, not an error', async (t) => {
  const root = workspace(t);

  assert.deepEqual(await readPluginConfig(root, 'word-count'), { ok: true, config: {} });
  // A bridge with no folder has nothing to read and nothing to complain about.
  assert.deepEqual(await readPluginConfig(null, 'word-count'), { ok: true, config: {} });
});

test('a configuration is written where it travels with the workspace, keys in order', async (t) => {
  const root = workspace(t);

  await writePluginConfig(root, 'word-count', { unit: 'words', limit: 120 });

  const path = join(root, pluginConfigPath('word-count'));
  assert.equal(pluginConfigPath('word-count'), '.orgdown/plugins/word-count/config.json');
  assert.equal(
    readFileSync(path, 'utf8'),
    ['{', '  "limit": 120,', '  "unit": "words"', '}', ''].join('\n'),
  );
  // …and it reads back as what was written.
  assert.deepEqual(await readPluginConfig(root, 'word-count'), {
    ok: true,
    config: { unit: 'words', limit: 120 },
  });
});

test('a file that is there but unreadable is an error, not an empty configuration', async (t) => {
  /*
   * This is the difference that matters: told "nothing is configured" when the
   * user *did* configure something, a plugin behaves in a way nobody asked for —
   * so the run is refused and the sentence names the file (`run.test.ts`).
   */
  const root = workspace(t);
  const directory = join(root, PLUGINS_DIRECTORY, 'word-count');

  writeFileSync(join(directory, PLUGIN_CONFIG_FILE), '{ this is not json');
  const broken = await readPluginConfig(root, 'word-count');
  assert.equal(broken.ok, false);
  assert.match((broken as { error: string }).error, /不是合法的 JSON/u);

  writeFileSync(join(directory, PLUGIN_CONFIG_FILE), JSON.stringify({ nested: { a: 1 } }));
  const wrong = await readPluginConfig(root, 'word-count');
  assert.equal(wrong.ok, false);
  assert.match((wrong as { error: string }).error, /一层键值对/u);
});
