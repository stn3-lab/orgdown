import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { test } from 'node:test';
import type { ChildLike, SpawnLike } from '../agents/cli-runner.ts';
import { PLUGINS_DIRECTORY, PLUGINS_FILE } from './registry.ts';
import { runCaptureTriggers, runScheduleTriggers } from './trigger.ts';

/** One plugin's folder, as an installed plugin is. */
const install = (
  root: string,
  id: string,
  manifest: Record<string, unknown>,
): void => {
  const directory = join(root, PLUGINS_DIRECTORY, id);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'plugin.json'), JSON.stringify({ manifestVersion: 1, id, ...manifest }));
};

/**
 * A workspace with three plugins: two woken by a capture, one only by hand.
 *
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspace = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-plugin-trigger-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  install(root, 'first', {
    name: '第一个',
    version: '1.0.0',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
    triggers: ['capture'],
  });
  install(root, 'second', {
    name: '第二个',
    version: '1.0.0',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
    triggers: ['capture', 'command'],
  });
  install(root, 'by-hand', {
    name: '手动的',
    version: '1.0.0',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
  });
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['first', 'second', 'by-hand'] }),
  );
  return root;
};

/**
 * A child that answers with whatever the test says, told apart by the folder it
 * was started in — which is the plugin's own folder, so the test can say "the
 * second one crashes" without depending on the order of anything else.
 */
const answeringSpawn = (
  answerFor: (pluginFolder: string) => { readonly answer?: string; readonly code?: number | null },
  seen: string[],
): SpawnLike => {
  return (_command, _args, options) => {
    const settings = answerFor(String(options.cwd ?? ''));
    const child: ChildLike = {
      stdout: Readable.from([settings.answer ?? '{}']),
      stderr: Readable.from(['']),
      stdin: new Writable({
        write(chunk, _encoding, callback) {
          seen.push(String(chunk));
          callback();
        },
      }),
      on(event: string, listener: (...args: never[]) => void) {
        if (event === 'close') {
          setImmediate(() => listener((settings.code ?? 0) as never, null as never));
        }
        return child;
      },
      kill() {
        return true;
      },
    };
    return child;
  };
};

test('a capture wakes the plugins that asked for one, and only those', async (t) => {
  /*
   * The three facts that make this a platform rather than a button: who is woken
   * comes from the manifest (`ADR-0134`), being woken still needs the
   * permission the run does, and a plugin nobody enabled is not woken at all.
   */
  const root = workspace(t);
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['second'] }),
  );
  const seen: string[] = [];
  const spawn = answeringSpawn(() => ({ answer: JSON.stringify({ text: '醒了' }) }), seen);

  const outcomes = await runCaptureTriggers({
    workspace: root,
    capture: { id: 'entry-1', day: '2026-09-07', content: '买牛奶' },
    spawnImpl: spawn,
  });

  assert.deepEqual(
    outcomes.map((outcome) => [outcome.id, outcome.result?.text]),
    [['second', '醒了']],
  );
  const request = JSON.parse(seen[0] ?? '{}') as { input: { capture: { content: string } } };
  assert.equal(request.input.capture.content, '买牛奶');
});

test('one plugin failing is not the others failing', async (t) => {
  const root = workspace(t);
  const seen: string[] = [];
  const spawn = answeringSpawn(
    (folder) => (folder.endsWith('/second') ? { code: 2 } : { answer: JSON.stringify({ text: '好' }) }),
    seen,
  );

  const outcomes = await runCaptureTriggers({
    workspace: root,
    capture: { id: 'entry-2', day: '2026-09-07', content: '一条记录' },
    spawnImpl: spawn,
  });

  assert.deepEqual(
    outcomes.map((outcome) => outcome.id),
    ['first', 'second'],
  );
  assert.equal(outcomes[0]?.result?.text, '好');
  assert.ok(outcomes[1]?.error !== undefined);
});

test('a workspace nobody configured wakes nobody, quietly', async () => {
  /*
   * The application fires this after every capture, whether or not a bridge has
   * a folder. An error per entry would be noise the user cannot act on; an empty
   * list is the truth.
   */
  assert.deepEqual(
    await runCaptureTriggers({
      workspace: null,
      capture: { id: 'entry-3', day: '2026-09-07', content: '随便' },
    }),
    [],
  );
});

test('the workspace file is read, so a trigger cannot be invented from nowhere', async (t) => {
  const root = workspace(t);
  const manifest = JSON.parse(
    readFileSync(join(root, PLUGINS_DIRECTORY, 'by-hand', 'plugin.json'), 'utf8'),
  ) as { triggers?: unknown };
  const seen: string[] = [];

  // The plugin that declared nothing has nothing to be woken by.
  assert.equal(manifest.triggers, undefined);
  const outcomes = await runCaptureTriggers({
    workspace: root,
    capture: { id: 'entry-4', day: '2026-09-07', content: 'x' },
    spawnImpl: answeringSpawn(() => ({ answer: '{}' }), seen),
  });
  assert.deepEqual(
    outcomes.map((outcome) => outcome.id),
    ['first', 'second'],
  );
  // Two processes, not three: the plugin that asked for nothing was not started.
  assert.equal(seen.length, 2);
});

test('a scheduled plugin runs when its day comes round, and says why it ran', async (t) => {
  /*
   * The application asks, the host decides who is due (`ADR-0136` §1, §3), and
   * the run input says which occasion this is (§5).
   */
  const root = workspace(t);
  install(root, 'daily', {
    name: '每天的',
    version: '1.0.0',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
    triggers: ['schedule'],
    schedule: 'day',
  });
  writeFileSync(join(root, PLUGINS_FILE), JSON.stringify({ version: 1, enabled: ['daily'] }));
  // Yesterday: today's turn is due.
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'daily', 'last-run'),
    `${new Date(2026, 8, 15, 8, 0).toISOString()}\n`,
  );

  const seen: string[] = [];
  const outcomes = await runScheduleTriggers({
    workspace: root,
    now: new Date(2026, 8, 16, 8, 0),
    spawnImpl: answeringSpawn(() => ({ answer: JSON.stringify({ text: '今天也跑过了' }) }), seen),
  });

  assert.deepEqual(
    outcomes.map((outcome) => [outcome.id, outcome.result?.text]),
    [['daily', '今天也跑过了']],
  );
  const request = JSON.parse(seen[0] ?? '{}') as { input: { trigger: string } };
  assert.equal(request.input.trigger, 'schedule');
  // The marker moved, so the same day does not run twice.
  const second = await runScheduleTriggers({
    workspace: root,
    now: new Date(2026, 8, 16, 20, 0),
    spawnImpl: answeringSpawn(() => ({ answer: '{}' }), seen),
  });
  assert.deepEqual(second, []);
});

test('the marker moves even when the plugin failed, so it is not retried all day', async (t) => {
  const root = workspace(t);
  install(root, 'broken', {
    name: '坏掉的',
    version: '1.0.0',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
    triggers: ['schedule'],
    schedule: 'day',
  });
  writeFileSync(join(root, PLUGINS_FILE), JSON.stringify({ version: 1, enabled: ['broken'] }));
  const now = new Date(2026, 8, 16, 8, 0);
  const seen: string[] = [];

  const outcomes = await runScheduleTriggers({
    workspace: root,
    now,
    spawnImpl: answeringSpawn(() => ({ code: 3 }), seen),
  });

  assert.ok(outcomes[0]?.error !== undefined);
  assert.equal(
    readFileSync(join(root, PLUGINS_DIRECTORY, 'broken', 'last-run'), 'utf8').trim(),
    now.toISOString(),
  );
  // …and the next check of the same day does not try again.
  assert.deepEqual(
    await runScheduleTriggers({
      workspace: root,
      now: new Date(2026, 8, 16, 9, 0),
      spawnImpl: answeringSpawn(() => ({ answer: '{}' }), seen),
    }),
    [],
  );
});

test('two checks at once give the plugin one turn, not two', async (t) => {
  /*
   * The probe found this: a window that mounted twice asked twice, both checks
   * read "yesterday" before either had written the marker, and one day got two
   * runs. The marker is claimed **before** the run, so the second reader sees the
   * turn as taken.
   */
  const root = workspace(t);
  install(root, 'daily', {
    name: '每天的',
    version: '1.0.0',
    command: 'node',
    args: ['plugin.mjs'],
    permissions: ['workspace:read'],
    triggers: ['schedule'],
    schedule: 'day',
  });
  writeFileSync(join(root, PLUGINS_FILE), JSON.stringify({ version: 1, enabled: ['daily'] }));
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'daily', 'last-run'),
    `${new Date(2026, 8, 15, 8, 0).toISOString()}\n`,
  );
  const seen: string[] = [];
  const spawnImpl = answeringSpawn(() => ({ answer: JSON.stringify({ text: '跑过了' }) }), seen);
  const now = new Date(2026, 8, 16, 8, 0);

  const [first, second] = await Promise.all([
    runScheduleTriggers({ workspace: root, now, spawnImpl }),
    runScheduleTriggers({ workspace: root, now, spawnImpl }),
  ]);

  const total = [...first, ...second];
  assert.equal(total.length, 1);
  assert.equal(seen.length, 1);
});

test('nothing scheduled, nothing due, nothing run', async (t) => {
  const root = workspace(t);
  const seen: string[] = [];

  // No workspace at all is the quiet answer a capture gets.
  assert.deepEqual(
    await runScheduleTriggers({ workspace: null, now: new Date(2026, 8, 16) }),
    [],
  );
  // The plugins in this fixture are enabled but not scheduled.
  assert.deepEqual(
    await runScheduleTriggers({
      workspace: root,
      now: new Date(2026, 8, 16),
      spawnImpl: answeringSpawn(() => ({ answer: '{}' }), seen),
    }),
    [],
  );
  assert.equal(seen.length, 0);
});
