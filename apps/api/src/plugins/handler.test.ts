import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Readable, Writable } from 'node:stream';
import type { ChildLike, SpawnLike } from '../agents/cli-runner.ts';
import {
  handlePluginImport,
  handlePluginList,
  handlePluginSetConfig,
  handlePluginSetEnabled,
  handlePluginTrigger,
  handlePluginUninstall,
} from './handler.ts';
import {
  listPlugins,
  PLUGINS_DIRECTORY,
  PLUGINS_FILE,
  readEnabledPlugins,
} from './registry.ts';
import { PLUGIN_IMPORT_LIMIT_BYTES } from './run.ts';

/** A workspace holding one installed plugin. */
const withPlugin = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-plugins-enable-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, PLUGINS_DIRECTORY, 'word-count');
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'word-count',
      name: '字数统计',
      version: '1.0.0',
      description: '数一数一篇文章有多少字。',
      command: 'node',
      args: ['count.mjs'],
      permissions: ['workspace:read'],
    }),
  );
  return root;
};

/**
 * The same workspace, with a plugin that reads `.csv` (`ADR-0163`).
 *
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const withImportPlugin = (t: { after: (fn: () => void) => void }): string => {
  const root = withPlugin(t);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'word-count', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'word-count',
      name: '字数统计',
      version: '1.0.0',
      description: '数一数一篇文章有多少字。',
      command: 'node',
      args: ['count.mjs'],
      permissions: [],
      imports: [{ extension: 'csv', name: 'Zotero 导出（CSV）' }],
    }),
  );
  // Enabled, because a plugin the user turned off is not asked anything, and
  // this test is about the handover rather than about the switch.
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['word-count'] }),
  );
  return root;
};

/** A child that answers whatever the route test wants to hear. */
const answeringChild = (answer: string): ChildLike => {
  const child: ChildLike = {
    stdout: Readable.from([answer]),
    stderr: Readable.from(['']),
    stdin: new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
    }),
    on(event: string, listener: (...args: never[]) => void) {
      if (event === 'close') {
        setImmediate(() => listener(0 as never, null as never));
      }
      return child;
    },
    kill() {
      return true;
    },
  };
  return child;
};


/** A workspace whose one plugin asks to be woken every day, last ran `lastRun`. */
const workspaceWithSchedule = (
  t: { after: (fn: () => void) => void },
  lastRun: Date,
): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-plugin-schedule-handler-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, PLUGINS_DIRECTORY, 'daily');
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'daily',
      name: '每天的',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      permissions: ['workspace:read'],
      triggers: ['schedule'],
      schedule: 'day',
    }),
  );
  writeFileSync(join(directory, 'last-run'), `${lastRun.toISOString()}\n`);
  writeFileSync(join(root, PLUGINS_FILE), JSON.stringify({ version: 1, enabled: ['daily'] }));
  return root;
};

/** A child that answers with what the test says, recording what it was sent. */
const fakeSpawn = (seen: string[], answer: Record<string, unknown>): SpawnLike => () => {
  const child: ChildLike = {
    stdout: Readable.from([JSON.stringify(answer)]),
    stderr: Readable.from(['']),
    stdin: new Writable({
      write(chunk, _encoding, callback) {
        seen.push(String(chunk));
        callback();
      },
    }),
    on(event: string, listener: (...args: never[]) => void) {
      if (event === 'close') {
        setImmediate(() => listener(0 as never, null as never));
      }
      return child;
    },
    kill() {
      return true;
    },
  };
  return child;
};

test('enabling a plugin writes it beside the workspace', async (t) => {
  const workspace = withPlugin(t);

  const result = await handlePluginSetEnabled({ id: 'word-count', enabled: true }, workspace);

  assert.equal(result.status, 200);
  assert.deepEqual(await readEnabledPlugins(workspace), ['word-count']);
  // The answer is the list as it now stands, so a caller never has to ask twice.
  const plugins = (result.body as { plugins: readonly { id: string; enabled: boolean }[] }).plugins;
  assert.equal(plugins[0]?.id, 'word-count');
  assert.equal(plugins[0]?.enabled, true);
});

test('turning it off again leaves an empty list, not an empty string', async (t) => {
  const workspace = withPlugin(t);
  await handlePluginSetEnabled({ id: 'word-count', enabled: true }, workspace);

  await handlePluginSetEnabled({ id: 'word-count', enabled: false }, workspace);

  assert.deepEqual(await readEnabledPlugins(workspace), []);
  assert.match(
    String((await import('node:fs')).readFileSync(join(workspace, PLUGINS_FILE), 'utf8')),
    /"enabled": \[\]/u,
  );
});

test('refuses a plugin that is not installed, instead of remembering its name', async (t) => {
  const workspace = withPlugin(t);

  const result = await handlePluginSetEnabled({ id: 'never-written', enabled: true }, workspace);

  assert.equal(result.status, 404);
  // A list is not a place to keep names of things that are not there: a typo
  // would look like a plugin that does nothing.
  assert.deepEqual(await readEnabledPlugins(workspace), []);
});

test('refuses a request that does not say what it wants', async (t) => {
  const workspace = withPlugin(t);

  assert.equal((await handlePluginSetEnabled({ enabled: true }, workspace)).status, 400);
  assert.equal((await handlePluginSetEnabled({ id: 'word-count' }, workspace)).status, 400);
  assert.equal((await handlePluginSetEnabled({ id: 'word-count', enabled: 'yes' }, workspace)).status, 400);
});

test('has nothing to enable before a workspace is open', async () => {
  const result = await handlePluginSetEnabled({ id: 'word-count', enabled: true }, null);

  assert.equal(result.status, 404);
});

test('a plugin this version cannot run cannot be turned on either', async (t) => {
  const workspace = withPlugin(t);
  writeFileSync(
    join(workspace, PLUGINS_DIRECTORY, 'word-count', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'word-count',
      name: '字数统计',
      version: '1.0.0',
      command: 'node',
      args: ['count.mjs'],
      permissions: ['workspace:read'],
      engines: { orgdown: '^9.0.0' },
    }),
  );

  /*
   * Flipping the switch would promise a plugin that is never asked
   * (`ADR-0143`). Turning one *off* still works: a stale name in the list has to
   * be removable.
   */
  const refused = await handlePluginSetEnabled({ id: 'word-count', enabled: true }, workspace);
  assert.equal(refused.status, 409);
  assert.match(String((refused.body as { error: string }).error), /\^9\.0\.0/u);
  assert.deepEqual(await readEnabledPlugins(workspace), []);

  assert.equal((await handlePluginSetEnabled({ id: 'word-count', enabled: false }, workspace)).status, 200);
});

test('uninstalling forgets the name, and says where the program still is', async (t) => {
  const workspace = withPlugin(t);
  await handlePluginSetEnabled({ id: 'word-count', enabled: true }, workspace);

  const result = await handlePluginUninstall({ id: 'word-count' }, workspace);

  /*
   * "Uninstall" is about the enabled list, not the folder (`ADR-0125` §5.5): an
   * application that deletes folders out of a folder somebody granted it is not
   * one to point at your notes. So the name is gone from the list, the program
   * is still installed, and the answer says where.
   */
  assert.equal(result.status, 200);
  assert.deepEqual(await readEnabledPlugins(workspace), []);
  assert.equal((result.body as { folder: string }).folder, `${PLUGINS_DIRECTORY}/word-count`);
  assert.equal((await listPlugins(workspace))[0]?.id, 'word-count');
});

test('uninstalling cleans up a name whose folder somebody already deleted', async (t) => {
  const workspace = withPlugin(t);
  await handlePluginSetEnabled({ id: 'word-count', enabled: true }, workspace);
  rmSync(join(workspace, PLUGINS_DIRECTORY, 'word-count'), { recursive: true, force: true });

  // The folder is gone and the name is not: this is the one case only this route
  // can fix, and it is not the same as "there is nothing to remove".
  assert.equal((await handlePluginUninstall({ id: 'word-count' }, workspace)).status, 200);
  assert.deepEqual(await readEnabledPlugins(workspace), []);
});

test('uninstalling something this workspace never had is a refusal, not a success', async (t) => {
  const workspace = withPlugin(t);

  assert.equal((await handlePluginUninstall({ id: 'never-written' }, workspace)).status, 404);
  assert.equal((await handlePluginUninstall({}, workspace)).status, 400);
  assert.equal((await handlePluginUninstall({ id: 'word-count' }, null)).status, 404);
});

test('a capture wakes nobody when no plugin asked for one', async (t) => {
  /*
   * The application fires this after every entry it writes, so the common answer
   * has to be cheap and quiet: the plugin here declares no trigger, and the
   * answer is an empty list rather than an error the user cannot act on.
   */
  const workspace = withPlugin(t);
  await handlePluginSetEnabled({ id: 'word-count', enabled: true }, workspace);

  const result = await handlePluginTrigger(
    { event: 'capture', entry: { id: 'entry-1', day: '2026-09-07', content: '买牛奶' } },
    workspace,
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { results: [] });
});

test('an event we do not have, or an entry that says nothing, is refused', async (t) => {
  const workspace = withPlugin(t);

  // One usable event so far, and a caller with a different idea of the interface
  // is told so rather than silently getting nothing.
  assert.equal((await handlePluginTrigger({ event: 'later' }, workspace)).status, 400);
  assert.equal(
    (await handlePluginTrigger({ event: 'capture', entry: { id: 'e', content: '   ' } }, workspace))
      .status,
    400,
  );
  assert.equal(
    (await handlePluginTrigger({ event: 'capture', entry: { content: '买牛奶' } }, workspace)).status,
    400,
  );
});

test('nowhere to look is no plugins, not a failure', async () => {
  // A bridge started without a folder has nothing installed, and a capture is
  // still a capture: the honest answer is that nobody was listening.
  const result = await handlePluginTrigger(
    { event: 'capture', entry: { id: 'entry-1', day: '', content: '买牛奶' } },
    null,
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { results: [] });
});

test('a plugin is configured where it can travel with the workspace', async (t) => {
  /*
   * The host stores what it is given and interprets nothing — the keys belong to
   * the plugin (`ADR-0125` §5.2) — and answers with the list as it now stands,
   * the same shape `/plugins/enable` uses, so a caller never has to ask twice.
   */
  const workspace = withPlugin(t);

  const result = await handlePluginSetConfig(
    { id: 'word-count', config: { unit: 'words' } },
    workspace,
  );

  assert.equal(result.status, 200);
  const plugins = (result.body as { plugins: readonly { config: unknown }[] }).plugins;
  assert.deepEqual(plugins[0]?.config, { unit: 'words' });
  assert.equal(
    readFileSync(join(workspace, '.orgdown/plugins/word-count/config.json'), 'utf8'),
    ['{', '  "unit": "words"', '}', ''].join('\n'),
  );
});

test('a configuration that is not a flat set of values is refused', async (t) => {
  const workspace = withPlugin(t);

  // A nested object is a structure a key/value editor cannot show, and a list is
  // not a key/value pair at all.
  const nested = await handlePluginSetConfig(
    { id: 'word-count', config: { nested: { a: 1 } } },
    workspace,
  );
  assert.equal(nested.status, 400);
  assert.match(String((nested.body as { error: string }).error), /flat object/u);
  const missing = await handlePluginSetConfig({ id: 'word-count' }, workspace);
  assert.equal(missing.status, 400);
  const anonymous = await handlePluginSetConfig({ config: {} }, workspace);
  assert.equal(anonymous.status, 400);
  // Nothing was written by any of them: a refused request leaves no file behind.
  assert.equal(existsSync(join(workspace, '.orgdown/plugins/word-count/config.json')), false);
});

test('a plugin nobody installed cannot be configured', async (t) => {
  const workspace = withPlugin(t);

  const result = await handlePluginSetConfig({ id: 'never-written', config: {} }, workspace);

  assert.equal(result.status, 404);
  assert.equal(
    (await handlePluginSetConfig({ id: 'word-count', config: {} }, null)).status,
    404,
  );
});

test('enabling a scheduled plugin writes the baseline, so it does not run at once', async (t) => {
  /*
   * Enable is permission to be asked, not a run (`ADR-0065`, `ADR-0136` §4): the
   * first scheduled turn is the next due moment, and the settings can say when
   * that was because the marker exists from the first second.
   */
  const workspace = withPlugin(t);
  writeFileSync(
    join(workspace, PLUGINS_DIRECTORY, 'word-count', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'word-count',
      name: '字数统计',
      version: '1.0.0',
      command: 'node',
      args: ['count.mjs'],
      permissions: ['workspace:read'],
      triggers: ['schedule'],
      schedule: 'day',
    }),
  );

  await handlePluginSetEnabled({ id: 'word-count', enabled: true }, workspace);

  const marker = join(workspace, PLUGINS_DIRECTORY, 'word-count', 'last-run');
  assert.equal(existsSync(marker), true);
  assert.match(readFileSync(marker, 'utf8'), /^\d{4}-\d{2}-\d{2}T/u);
  // …and the list can say when it last had its turn.
  const listed = await handlePluginList(workspace);
  const plugin = (listed.body as { plugins: readonly { lastRun: string | null }[] }).plugins[0];
  assert.match(String(plugin?.lastRun), /^\d{4}-\d{2}-\d{2}T/u);
});

test('a folder whose manifest cannot be read is named, not skipped', async (t) => {
  /*
   * Somebody copies a plugin folder in and opens the settings: the list is what
   * they are looking at, and a name that is simply absent is not an answer
   * (`ADR-0193`). The host says why — the same sentence the command line tool
   * prints (`ADR-0192`).
   */
  const workspace = withPlugin(t);
  mkdirSync(join(workspace, PLUGINS_DIRECTORY, 'half-written'), { recursive: true });
  writeFileSync(
    join(workspace, PLUGINS_DIRECTORY, 'half-written', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'half-written',
      name: '写了一半',
      version: '1.0.0',
      command: 'node',
      triggers: ['capture'],
      permissions: [],
    }),
  );
  mkdirSync(join(workspace, PLUGINS_DIRECTORY, 'no-manifest'), { recursive: true });

  const listed = (await handlePluginList(workspace)).body as {
    readonly plugins: readonly { readonly id: string }[];
    readonly unreadable: readonly { readonly folder: string; readonly error: string }[];
  };

  // The readable one is still a plugin, and the two others are named.
  assert.deepEqual(
    listed.plugins.map((plugin) => plugin.id),
    ['word-count'],
  );
  assert.deepEqual(
    listed.unreadable.map((entry) => entry.folder),
    ['half-written', 'no-manifest'],
  );
  assert.match(listed.unreadable[0]?.error ?? '', /声明了 capture 就要同时声明 workspace:read/u);
  assert.match(listed.unreadable[1]?.error ?? '', /没有 plugin\.json/u);
});

test('a scheduled plugin whose day has come round is woken by a check', async (t) => {
  // Yesterday, whatever today is: the check judges local days (`ADR-0136` §3).
  const workspace = workspaceWithSchedule(t, new Date(Date.now() - 86_400_000));
  const seen: string[] = [];

  const result = await handlePluginTrigger(
    { event: 'schedule' },
    workspace,
    fakeSpawn(seen, { text: '今天也跑过了' }),
  );

  assert.equal(result.status, 200);
  const results = (result.body as { results: readonly { result?: { text: string } }[] }).results;
  assert.equal(results[0]?.result?.text, '今天也跑过了');
  const request = JSON.parse(seen[0] ?? '{}') as { input: { trigger: string } };
  assert.equal(request.input.trigger, 'schedule');
});

test('the import route hands one file over and answers with the document', async (t) => {
  /*
   * `ADR-0163`: the bytes arrive base64 in the request (JSON has no bytes) and
   * the plugin's answer goes back as it came — the document plus the report the
   * plan will count.
   */
  const workspace = withImportPlugin(t);
  const answer = JSON.stringify({ text: '* 一篇论文\n', kept: [{ reason: 'html', text: '<i>' }] });

  const result = await handlePluginImport(
    {
      id: 'word-count',
      name: '我的文库.csv',
      bytes: Buffer.from('Title\n一篇论文\n', 'utf8').toString('base64'),
    },
    workspace,
    () => answeringChild(answer),
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    text: '* 一篇论文\n',
    writes: [],
    captures: [],
    creates: [],
    kept: [{ reason: 'html', text: '<i>' }],
  });
});

test('the import route says whose mistake a refusal is', async (t) => {
  const workspace = withImportPlugin(t);
  /**
   * A run that must never start: the three refusals below are decided before a
   * process is.
   */
  const never = (): never => {
    throw new Error('a refused import must not start a process');
  };

  // The caller sent something incomplete.
  assert.equal((await handlePluginImport({ name: 'x.csv' }, workspace, never)).status, 400);
  assert.equal(
    (await handlePluginImport({ id: 'word-count', name: 'x.csv' }, workspace, never)).status,
    400,
  );

  // A plugin this workspace does not have.
  assert.equal(
    (
      await handlePluginImport(
        { id: 'nope', name: 'x.csv', bytes: 'AAAA' },
        workspace,
        never,
      )
    ).status,
    404,
  );

  // A format the plugin never declared: the request contradicts the manifest.
  const undeclared = await handlePluginImport(
    { id: 'word-count', name: '照片.png', bytes: 'AAAA' },
    workspace,
    never,
  );
  assert.equal(undeclared.status, 409);
  assert.match(String((undeclared.body as { error: string }).error), /没有声明要读/u);

  // And a file over the ceiling is its own answer, not the plugin's failure.
  const tooLarge = await handlePluginImport(
    {
      id: 'word-count',
      name: '巨大.csv',
      bytes: Buffer.alloc(PLUGIN_IMPORT_LIMIT_BYTES + 1).toString('base64'),
    },
    workspace,
    never,
  );
  assert.equal(tooLarge.status, 413);
  assert.match(String((tooLarge.body as { error: string }).error), /太大了/u);
});
