import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { test } from 'node:test';
import { activityDayOf } from '@orgdown/orgdown-core';
import type { ChildLike, SpawnLike } from '../agents/cli-runner.ts';
import { PLUGINS_DIRECTORY } from './registry.ts';
import { PLUGIN_IMPORT_LIMIT_BYTES, runPlugin } from './run.ts';

/** A child process that answers however the test says. */
const fakeChild = ({
  answer = '{}',
  code = 0,
  stderr = '',
  onStdin,
  neverCloses = false,
}: {
  readonly answer?: string;
  readonly code?: number | null;
  readonly stderr?: string;
  readonly onStdin?: (text: string) => void;
  readonly neverCloses?: boolean;
}): ChildLike => {
  const listeners = new Map<string, ((...args: never[]) => void)[]>();
  const child: ChildLike = {
    stdout: Readable.from([answer]),
    stderr: Readable.from([stderr]),
    stdin: new Writable({
      write(chunk, _encoding, callback) {
        onStdin?.(String(chunk));
        callback();
      },
    }),
    on(event: string, listener: (...args: never[]) => void) {
      listeners.set(event, [...(listeners.get(event) ?? []), listener]);
      if (!neverCloses && event === 'close') {
        /*
         * After the output has been emitted, because that is when a real process
         * closes: a fake that closed first would let a reader-on-close bug pass.
         */
        setImmediate(() => listener(code as never, null as never));
      }
      return child;
    },
    kill() {
      return true;
    },
  };
  return child;
};

/** A spawn that records what it was asked to run. */
const recordingSpawn = (
  child: ChildLike,
): { readonly spawn: SpawnLike; readonly calls: { command: string; cwd: string | undefined }[] } => {
  const calls: { command: string; cwd: string | undefined }[] = [];
  const spawn: SpawnLike = (command, _args, options) => {
    calls.push({ command, cwd: options.cwd });
    return child;
  };
  return { spawn, calls };
};

/**
 * Builds a workspace with one enabled plugin holding one note.
 * @param t - Test context, used to clean up afterwards.
 * @param permissions - What the plugin asks for.
 * @returns The workspace path.
 */
const workspace = (
  t: { after: (fn: () => void) => void },
  permissions: readonly string[] = ['workspace:read'],
): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-plugin-run-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY, 'orgdown-srs'), { recursive: true });
  mkdirSync(join(root, 'notes'), { recursive: true });
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  writeFileSync(join(root, 'notes/reading.org'), '#+TITLE: Reading\n\n间隔重复\n');
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      permissions,
    }),
  );
  writeFileSync(join(root, '.orgdown/plugins.json'), JSON.stringify({ version: 1, enabled: ['orgdown-srs'] }));
  return root;
};

test('the file goes to a plugin that declared workspace:read', async (t) => {
  const root = workspace(t);
  let seen = '';
  const { spawn, calls } = recordingSpawn(
    fakeChild({
      answer: JSON.stringify({ text: '三处该复习' }),
      onStdin: (text) => {
        seen = text;
      },
    }),
  );

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    path: 'notes/reading.org',
    spawnImpl: spawn,
  });

  assert.deepEqual(result, { text: '三处该复习', writes: [], captures: [], creates: [], kept: [] });
  const request = JSON.parse(seen) as { version: number; plugin: string; input: { text: string } };
  assert.equal(request.version, 1);
  assert.equal(request.plugin, 'orgdown-srs');
  assert.match(request.input.text, /间隔重复/u);
  // The plugin is run from its own folder, with the workspace in reach.
  assert.equal(calls[0]?.cwd, join(root, PLUGINS_DIRECTORY, 'orgdown-srs'));
});

test('the day’s record goes to a plugin that declared activity:read, and to nobody else', async (t) => {
  /*
   * `ADR-0244`: the machine's own record is not workspace text — it is what the
   * shell watched — so it travels on its own word, and the shape it travels in
   * is the three facts `ADR-0152` says the record is about.
   */
  const root = workspace(t, ['activity:read']);
  const atToday = (hour: number): string => {
    const moment = new Date();
    moment.setHours(hour, 0, 0, 0);
    return moment.toISOString();
  };
  const today = activityDayOf(new Date());
  mkdirSync(join(root, '.orgdown/activity'), { recursive: true });
  writeFileSync(
    join(root, '.orgdown/activity', `${today}.jsonl`),
    [
      // A title in the file, to prove the host does not pass it on.
      JSON.stringify({ at: atToday(9), app: 'com.apple.dt.Xcode', windowTitle: '工资表.ods', idle: false }),
      JSON.stringify({ at: atToday(10), app: 'com.apple.dt.Xcode', idle: true }),
      'this line is not a sample and is skipped',
      '',
    ].join('\n'),
  );
  /* Another day, so "today" is a claim the test can falsify. */
  writeFileSync(
    join(root, '.orgdown/activity', '1999-01-01.jsonl'),
    JSON.stringify({ at: '1999-01-01T09:00:00.000Z', app: 'com.example.yesterday', idle: false }),
  );

  let seen = '';
  const { spawn } = recordingSpawn(
    fakeChild({
      answer: JSON.stringify({ text: '收到' }),
      onStdin: (text) => {
        seen = text;
      },
    }),
  );

  await runPlugin({ workspace: root, id: 'orgdown-srs', spawnImpl: spawn });

  const request = JSON.parse(seen) as {
    input: { activity?: { day: string; samples: readonly Record<string, unknown>[] } };
  };
  assert.equal(request.input.activity?.day, today);
  assert.deepEqual(request.input.activity?.samples, [
    { at: atToday(9), app: 'com.apple.dt.Xcode', idle: false, withheld: false },
    { at: atToday(10), app: 'com.apple.dt.Xcode', idle: true, withheld: false },
  ]);

  /* And without the word: no field at all, rather than an empty one. */
  const without = workspace(t, ['workspace:read']);
  let seenWithout = '';
  const other = recordingSpawn(
    fakeChild({
      answer: '{}',
      onStdin: (text) => {
        seenWithout = text;
      },
    }),
  );
  await runPlugin({ workspace: without, id: 'orgdown-srs', spawnImpl: other.spawn });
  const plain = JSON.parse(seenWithout) as { input: Record<string, unknown> };
  assert.equal('activity' in plain.input, false);
});

test('a plugin that asked for the record is given an empty day, not an error', async (t) => {
  /*
   * The record is written only while the user has it switched on in the shell's
   * settings (`ADR-0152`), so "there is nothing for today" is the common case
   * rather than a failure — and a plugin can only tell it apart from "you may
   * not look" if the field is there with an empty list.
   */
  const root = workspace(t, ['activity:read']);
  let seen = '';
  const { spawn } = recordingSpawn(
    fakeChild({
      answer: '{}',
      onStdin: (text) => {
        seen = text;
      },
    }),
  );

  const result = await runPlugin({ workspace: root, id: 'orgdown-srs', spawnImpl: spawn });

  assert.deepEqual(result, { text: '', writes: [], captures: [], creates: [], kept: [] });
  const request = JSON.parse(seen) as { input: { activity?: { day: string; samples: unknown[] } } };
  assert.equal(request.input.activity?.day, activityDayOf(new Date()));
  assert.deepEqual(request.input.activity?.samples, []);
});

test('a recording goes to a plugin as a path, and only with workspace:read', async (t) => {
  /*
   * `ADR-0185`: the transcriber port. The plugin is handed the **path** — the
   * absolute one because a plugin runs in its own folder, not in the workspace —
   * and answers with the text, exactly as a program named in the settings does.
   */
  const root = workspace(t);
  let seen = '';
  const { spawn } = recordingSpawn(
    fakeChild({
      answer: JSON.stringify({ text: '转写出来的话' }),
      onStdin: (text) => {
        seen = text;
      },
    }),
  );

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    trigger: 'transcribe',
    audio: {
      path: 'journal/attachments/note.m4a',
      name: 'note.m4a',
      absolute: join(root, 'journal/attachments/note.m4a'),
    },
    spawnImpl: spawn,
  });

  assert.deepEqual(result, {
    text: '转写出来的话',
    writes: [],
    captures: [],
    creates: [],
    kept: [],
  });
  const request = JSON.parse(seen) as {
    input: { trigger: string; audio: { path: string; name: string; absolute: string } };
  };
  assert.equal(request.input.trigger, 'transcribe');
  assert.equal(request.input.audio.path, 'journal/attachments/note.m4a');
  assert.equal(request.input.audio.name, 'note.m4a');
  assert.equal(request.input.audio.absolute, join(root, 'journal/attachments/note.m4a'));

  // A plugin that never said it reads the workspace is not pointed at a file.
  const closed = workspace(t, []);
  const refused = await runPlugin({
    workspace: closed,
    id: 'orgdown-srs',
    trigger: 'transcribe',
    audio: { path: 'journal/attachments/note.m4a', name: 'note.m4a', absolute: 'x' },
    spawnImpl: recordingSpawn(fakeChild({})).spawn,
  });
  assert.match(
    'error' in refused ? refused.error : '',
    /没有声明 workspace:read，不能把录音交给它/u,
  );
});

test('the entry goes to a plugin woken by a capture, and nothing else does', async (t) => {
  /*
   * A capture trigger is the plugin asking to be told about new entries
   * (`ADR-0134`). What it is handed is that one entry — no path, no file, no
   * window on the rest of the workspace — which is the same discipline the file
   * input has followed since `ADR-0003`.
   */
  const root = workspace(t);
  let seen = '';
  const { spawn } = recordingSpawn(
    fakeChild({
      answer: JSON.stringify({ text: '记下了' }),
      onStdin: (text) => {
        seen = text;
      },
    }),
  );

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    // The caller says why it is running; `runCaptureTriggers` passes this
    // (`ADR-0136` §5).
    trigger: 'capture',
    capture: { id: 'entry-1', day: '2026-09-07', content: '买牛奶 #家务' },
    spawnImpl: spawn,
  });

  assert.deepEqual(result, { text: '记下了', writes: [], captures: [], creates: [], kept: [] });
  const request = JSON.parse(seen) as { input: Record<string, unknown> };
  assert.deepEqual(request.input, {
    // A plugin's own configuration travels with every run (`ADR-0125` §5.2),
    // and this one has nothing configured. `trigger` says why it is running
    // (`ADR-0136` §5): a plugin that answers a question when asked and does
    // something else on its daily turn needs to tell the two apart.
    config: {},
    trigger: 'capture',
    capture: { id: 'entry-1', day: '2026-09-07', content: '买牛奶 #家务' },
  });
});

test('a capture is not handed to a plugin that cannot read', async (t) => {
  const root = workspace(t, ['journal:capture']);
  let started = 0;
  const { spawn } = recordingSpawn(
    fakeChild({
      onStdin: () => {
        started += 1;
      },
    }),
  );

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    capture: { id: 'entry-1', day: '2026-09-07', content: '买牛奶' },
    spawnImpl: spawn,
  });

  assert.deepEqual(result, {
    error: '插件「间隔重复」没有声明 workspace:read，不能把这条记录给它。',
    missingPermission: 'workspace:read',
  });
  // Refused before the process exists, which is the promise a permission makes.
  assert.equal(started, 0);
});

test('the configuration travels with the run, and needs no permission', async (t) => {
  /*
   * A plugin's own settings are the user's answers to *its* questions, not
   * workspace text — so they are handed over without a permission of their own
   * (`ADR-0125` §5.2), and every run gets them: a manual run, a command, and a
   * capture alike.
   */
  const root = workspace(t);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'config.json'),
    JSON.stringify({ unit: 'words', limit: 120 }),
  );
  let seen = '';
  const { spawn } = recordingSpawn(
    fakeChild({
      answer: JSON.stringify({ text: '好了' }),
      onStdin: (text) => {
        seen = text;
      },
    }),
  );

  await runPlugin({ workspace: root, id: 'orgdown-srs', path: 'notes/reading.org', spawnImpl: spawn });

  const request = JSON.parse(seen) as { input: { config: unknown } };
  assert.deepEqual(request.input.config, { unit: 'words', limit: 120 });
});

test('a configuration that cannot be read stops the run instead of becoming {}', async (t) => {
  const root = workspace(t);
  writeFileSync(join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'config.json'), '{ not json');
  let started = 0;
  const { spawn } = recordingSpawn(
    fakeChild({
      onStdin: () => {
        started += 1;
      },
    }),
  );

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    path: 'notes/reading.org',
    spawnImpl: spawn,
  });

  assert.match((result as { error: string }).error, /配置读不出来/u);
  assert.match((result as { error: string }).error, /不是合法的 JSON/u);
  assert.equal(started, 0);
});

test('a plugin without workspace:read is not even started', async (t) => {
  const root = workspace(t, []);
  const { spawn, calls } = recordingSpawn(fakeChild({}));

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    path: 'notes/reading.org',
    spawnImpl: spawn,
  });

  assert.match((result as { error: string }).error, /workspace:read/u);
  assert.deepEqual(calls, []);
});

test('a write needs the permission, and has to stay inside the workspace', async (t) => {
  const root = workspace(t, ['workspace:read']);
  const refused = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(
      fakeChild({ answer: JSON.stringify({ writes: [{ path: 'notes/reading.org', content: 'x' }] }) }),
    ).spawn,
  });
  assert.match((refused as { error: string }).error, /workspace:write/u);

  // With the permission, the path is still checked: a plugin that can write may
  // write *here*, not anywhere.
  const writer = workspace(t, ['workspace:read', 'workspace:write']);
  const outside = await runPlugin({
    workspace: writer,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(
      fakeChild({
        answer: JSON.stringify({ writes: [{ path: '../outside.org', content: 'x' }] }),
      }),
    ).spawn,
  });
  assert.match((outside as { error: string }).error, /工作区之外/u);
});

test('a write is proposed, not applied by the bridge', async (t) => {
  const root = workspace(t, ['workspace:read', 'workspace:write']);
  const before = readFileSync(join(root, 'notes/reading.org'), 'utf8');

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(
      fakeChild({
        answer: JSON.stringify({ writes: [{ path: 'notes/reading.org', content: '改过了' }] }),
      }),
    ).spawn,
  });

  assert.deepEqual(result, {
    text: '',
    writes: [{ path: 'notes/reading.org', content: '改过了' }],
    captures: [],
    creates: [],
    kept: [],
  });
  /*
   * The bridge hands the proposal back; the application writes it, through the
   * same writers (and the same undo) as any other edit (`ADR-0036`).
   */
  assert.equal(readFileSync(join(root, 'notes/reading.org'), 'utf8'), before);
});

test('a new file is a proposal the bridge hands back, not a write', async (t) => {
  /*
   * `ADR-0140`: the protocol could *change* a file (`writes`) and *append an
   * entry* (`captures`), and had no way to say "here is something that is not
   * there yet" — which is exactly what a derivative is (a deck, a report, a
   * script). The bridge still writes nothing: it checks the permission, checks
   * the path, and hands the file back.
   */
  const root = workspace(t, ['workspace:read', 'workspace:write']);
  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(
      fakeChild({
        answer: JSON.stringify({
          creates: [{ path: 'journal/attachments/提纲.md', text: '# 提纲\n' }],
        }),
      }),
    ).spawn,
  });

  assert.deepEqual(result, {
    text: '',
    writes: [],
    captures: [],
    creates: [{ path: 'journal/attachments/提纲.md', text: '# 提纲\n' }],
    kept: [],
  });
  // Nothing was written: the application is what writes, and it decides how.
  assert.equal(existsSync(join(root, 'journal/attachments/提纲.md')), false);
});

test('creating a file needs the write permission, and has to stay inside the workspace', async (t) => {
  const root = workspace(t, ['workspace:read']);
  const { spawn } = recordingSpawn(
    fakeChild({ answer: JSON.stringify({ creates: [{ path: 'x.md', text: 'x' }] }) }),
  );

  /*
   * Unlike a file input, this can only be judged **after** the plugin answers —
   * nothing knows what it will ask for until it asks. What the refusal buys is
   * that the answer is thrown away rather than applied.
   */
  const refused = await runPlugin({ workspace: root, id: 'orgdown-srs', spawnImpl: spawn });
  assert.match((refused as { error: string }).error, /workspace:write/u);

  // And with the permission, a path that leaves the workspace is still refused —
  // the same rule the share route and `writes` follow.
  const allowed = workspace(t, ['workspace:read', 'workspace:write']);
  const outside = await runPlugin({
    workspace: allowed,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(
      fakeChild({ answer: JSON.stringify({ creates: [{ path: '../x.md', text: 'x' }] }) }),
    ).spawn,
  });
  assert.match((outside as { error: string }).error, /工作区之外/u);

  const malformed = await runPlugin({
    workspace: allowed,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(
      fakeChild({ answer: JSON.stringify({ creates: [{ path: 'x.md' }] }) }),
    ).spawn,
  });
  assert.match((malformed as { error: string }).error, /缺 path 或 text/u);
});

test('a journal capture needs its own permission', async (t) => {
  const root = workspace(t, ['workspace:read']);
  const refused = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(fakeChild({ answer: JSON.stringify({ captures: ['一件事'] }) })).spawn,
  });
  assert.match((refused as { error: string }).error, /journal:capture/u);

  const allowedRoot = workspace(t, ['journal:capture']);
  const allowed = await runPlugin({
    workspace: allowedRoot,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(fakeChild({ answer: JSON.stringify({ captures: ['一件事'] }) })).spawn,
  });
  assert.deepEqual((allowed as { captures: readonly string[] }).captures, ['一件事']);
});

test('a plugin that fails, hangs or talks nonsense is a failure, not an answer', async (t) => {
  const root = workspace(t);

  const crashed = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(fakeChild({ code: 2, stderr: 'boom\nmore' })).spawn,
  });
  assert.match((crashed as { error: string }).error, /没有正常结束：boom/u);

  const hung = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    timeoutMs: 10,
    spawnImpl: recordingSpawn(fakeChild({ neverCloses: true })).spawn,
  });
  assert.match((hung as { error: string }).error, /没有正常结束/u);

  const nonsense = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(fakeChild({ answer: 'not json' })).spawn,
  });
  assert.match((nonsense as { error: string }).error, /不是 JSON/u);
});

test('a plugin nobody enabled is not asked', async (t) => {
  const root = workspace(t);
  writeFileSync(join(root, '.orgdown/plugins.json'), JSON.stringify({ version: 1, enabled: [] }));

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    spawnImpl: recordingSpawn(fakeChild({})).spawn,
  });

  assert.match((result as { error: string }).error, /还没有启用/u);
});

test('a plugin written for another version is refused, and no process is started', async (t) => {
  const root = workspace(t);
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
      engines: { orgdown: '^9.0.0' },
    }),
  );

  /*
   * The refusal happens before the process exists, like the permission check
   * (`ADR-0003` §3): a plugin written against another protocol is not asked to
   * try, and the answer says both versions so somebody knows which to update
   * (`ADR-0143`).
   */
  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    path: 'notes/reading.org',
    spawnImpl: () => {
      throw new Error('a refused run must not start a process');
    },
  });

  assert.equal('error' in result, true);
  const failure = result as { readonly error: string; readonly incompatible?: boolean };
  assert.equal(failure.incompatible, true);
  assert.match(failure.error, /\^9\.0\.0/u);
  assert.match(failure.error, /0\.1\.0/u);
});

test('a plugin that is not installed is named, not guessed at', async (t) => {
  const root = workspace(t);
  const result = await runPlugin({
    workspace: root,
    id: 'not-installed',
    spawnImpl: recordingSpawn(fakeChild({})).spawn,
  });
  assert.match((result as { error: string }).error, /没有安装/u);
});

/**
 * Builds a workspace whose plugin **reads** one format (`ADR-0163`).
 *
 * @param t - Test context, used to clean up afterwards.
 * @param imports - What the manifest declares it reads.
 * @returns The workspace path.
 */
const readingWorkspace = (
  t: { after: (fn: () => void) => void },
  imports: readonly { readonly extension: string; readonly name: string }[],
): string => {
  const root = workspace(t);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'orgdown-srs', 'plugin.json'),
    JSON.stringify({
      manifestVersion: 1,
      id: 'orgdown-srs',
      name: '间隔重复',
      version: '1.0.0',
      command: 'node',
      args: ['plugin.mjs'],
      permissions: [],
      imports,
    }),
  );
  return root;
};

test('a file goes to the plugin that said it reads that format', async (t) => {
  /*
   * `ADR-0163`: the bytes travel base64, the occasion is named (`import`), and
   * no permission is involved — the file came from the user's own picker, so
   * nothing here reads the workspace.
   */
  const root = readingWorkspace(t, [{ extension: 'csv', name: 'Zotero 导出（CSV）' }]);
  let seen = '';
  const { spawn } = recordingSpawn(
    fakeChild({
      answer: JSON.stringify({
        text: '* 一篇论文\n',
        kept: [{ reason: 'html', text: '<i>' }],
      }),
      onStdin: (text) => {
        seen = text;
      },
    }),
  );

  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    importFile: { name: '我的文库.csv', bytes: new TextEncoder().encode('Title\n一篇论文\n') },
    trigger: 'import',
    spawnImpl: spawn,
  });

  assert.deepEqual(result, {
    text: '* 一篇论文\n',
    writes: [],
    captures: [],
    creates: [],
    kept: [{ reason: 'html', text: '<i>' }],
  });
  const request = JSON.parse(seen) as {
    readonly input: {
      readonly trigger: string;
      readonly import: { readonly name: string; readonly extension: string; readonly bytes: string };
    };
  };
  assert.equal(request.input.trigger, 'import');
  assert.equal(request.input.import.name, '我的文库.csv');
  assert.equal(request.input.import.extension, 'csv');
  // The bytes are the file, base64, ready for a plugin to decode.
  assert.equal(
    Buffer.from(request.input.import.bytes, 'base64').toString('utf8'),
    'Title\n一篇论文\n',
  );
});

test('a format the plugin never declared is refused before a process starts', async (t) => {
  const root = readingWorkspace(t, [{ extension: 'csv', name: 'Zotero 导出（CSV）' }]);
  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    importFile: { name: '照片.png', bytes: new Uint8Array([1, 2, 3]) },
    spawnImpl: () => {
      throw new Error('a refused import must not start a process');
    },
  });

  assert.equal('error' in result, true);
  assert.equal((result as { readonly refusal?: string }).refusal, 'undeclared-format');
  assert.match((result as { readonly error: string }).error, /没有声明要读 \.png/u);
});

test('a file over the ceiling is refused with its own sentence', async (t) => {
  /*
   * The bytes travel inside a JSON request, so a 200 MB export would build a
   * longer string than the machine has room for before the plugin was ever
   * started. Stated with a number rather than implied (`ADR-0145`'s rule about
   * refusals).
   */
  const root = readingWorkspace(t, [{ extension: 'csv', name: 'Zotero 导出（CSV）' }]);
  const result = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    importFile: {
      name: '巨大.csv',
      bytes: new Uint8Array(PLUGIN_IMPORT_LIMIT_BYTES + 1),
    },
    spawnImpl: () => {
      throw new Error('a refused import must not start a process');
    },
  });

  assert.equal((result as { readonly refusal?: string }).refusal, 'too-large');
  assert.match((result as { readonly error: string }).error, /太大了/u);
  assert.match((result as { readonly error: string }).error, /25 MB/u);
});

test('a report has to be in the vocabulary the plan can count', async (t) => {
  /*
   * `ADR-0163` §5: the reasons are the ones the application's own readers
   * report in, imported from the import package rather than copied, so a plugin
   * cannot invent a kind of loss the plan has no sentence for.
   */
  const root = readingWorkspace(t, [{ extension: 'csv', name: 'Zotero 导出（CSV）' }]);
  const unknown = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    importFile: { name: '我的文库.csv', bytes: new TextEncoder().encode('a') },
    spawnImpl: recordingSpawn(
      fakeChild({ answer: JSON.stringify({ text: 'x', kept: [{ reason: 'vibes', text: '?' }] }) }),
    ).spawn,
  });
  assert.match((unknown as { readonly error: string }).error, /说不清是什么：vibes/u);

  // And a report that is not a list at all, or an entry that is not an object,
  // is a failure rather than a shrug.
  const notAList = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    importFile: { name: '我的文库.csv', bytes: new TextEncoder().encode('a') },
    spawnImpl: recordingSpawn(fakeChild({ answer: JSON.stringify({ kept: 'html' }) })).spawn,
  });
  assert.match((notAList as { readonly error: string }).error, /kept 不是数组/u);

  const notAnObject = await runPlugin({
    workspace: root,
    id: 'orgdown-srs',
    importFile: { name: '我的文库.csv', bytes: new TextEncoder().encode('a') },
    spawnImpl: recordingSpawn(fakeChild({ answer: JSON.stringify({ kept: [3] }) })).spawn,
  });
  assert.match((notAnObject as { readonly error: string }).error, /kept 里有一项不是对象/u);
});
