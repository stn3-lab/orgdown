import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { test } from 'node:test';
import { activityDayOf, localDayOf } from '@orgdown/orgdown-core';
import { PLUGINS_DIRECTORY, PLUGINS_FILE } from './registry.ts';
import { runCaptureTriggers } from './trigger.ts';
import { runScheduleTriggers } from './trigger.ts';
import { runPlugin } from './run.ts';

/**
 * The example plugin, run for real.
 *
 * `examples/word-count` is the repository's own plugin, and this is what makes
 * the protocol an executable specification rather than a document: the same
 * file a person copies into their workspace is started here, by the same host
 * code paths a user's plugin goes through — manifest, permissions, stdin,
 * stdout, both triggers (`ADR-0134`, `ADR-0125` §5.4).
 *
 * A real process rather than a fake one on purpose. Everything else in this
 * folder tests the host with a child that answers what the test says; this one
 * would pass even if the example were broken, which is the one thing it must
 * not do.
 */
const EXAMPLE = fileURLToPath(new URL('../../../../examples/word-count', import.meta.url));

/**
 * A workspace with the example installed and enabled.
 *
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspace = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-example-plugin-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY), { recursive: true });
  mkdirSync(join(root, 'notes'), { recursive: true });
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  cpSync(EXAMPLE, join(root, PLUGINS_DIRECTORY, 'word-count'), { recursive: true });
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['word-count'] }),
  );
  writeFileSync(
    join(root, 'notes/reading.org'),
    ['#+TITLE: Reading', '', '间隔重复是有效的。', '这是第二行。', ''].join('\n'),
  );
  return root;
};

test('the example plugin counts a file it is given', async (t) => {
  const root = workspace(t);

  const result = await runPlugin({ workspace: root, id: 'word-count', path: 'notes/reading.org' });

  // Two lines of prose, the `#+TITLE:` line left out: 15 characters.
  assert.deepEqual(result, {
    text: '15 个字',
    writes: [],
    captures: [],
    creates: [],
    kept: [],
  });
});

const ACTIVITY_EXAMPLE = fileURLToPath(
  new URL('../../../../examples/activity-digest', import.meta.url),
);

test('the example plugin digests the machine’s own day, and no other day', async (t) => {
  /*
   * `ADR-0244`: the plugin declares `activity:read`, and the host hands it the
   * day the run is happening on. This is the whole loop — the real example file,
   * a real process, a real record on disk — because a shape described in a guide
   * and never executed is a shape nobody has ever used.
   */
  const root = mkdtempSync(join(tmpdir(), 'orgdown-activity-example-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY), { recursive: true });
  mkdirSync(join(root, '.orgdown/activity'), { recursive: true });
  cpSync(ACTIVITY_EXAMPLE, join(root, PLUGINS_DIRECTORY, 'activity-digest'), { recursive: true });
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['activity-digest'] }),
  );

  /*
   * Local moments, so the digest's clocks read the same whatever timezone the
   * suite runs in (`ADR-0194`: a test that only passes east of UTC is a test
   * that measures the machine).
   */
  const at = (hour: number, minute: number): string => {
    const moment = new Date();
    moment.setHours(hour, minute, 0, 0);
    return moment.toISOString();
  };
  const today = activityDayOf(new Date());
  writeFileSync(
    join(root, '.orgdown/activity', `${today}.jsonl`),
    [
      JSON.stringify({ at: at(9, 0), app: 'com.apple.dt.Xcode', idle: false }),
      JSON.stringify({ at: at(9, 5), app: 'com.apple.dt.Xcode', idle: false }),
      JSON.stringify({ at: at(11, 0), app: 'com.apple.Safari', idle: false }),
      /*
       * Five minutes after the one before it: a stretch is a run of samples no
       * further apart than the plugin's own gap, and in the real record the
       * shell's heartbeat is what decides that (`ACTIVITY_HEARTBEAT_MS`).
       */
      JSON.stringify({ at: at(11, 5), app: 'com.apple.Safari', idle: false }),
      JSON.stringify({ at: at(11, 10), app: 'com.apple.Safari', idle: false }),
      '',
    ].join('\n'),
  );
  /* A day the plugin must not be able to see, so "today" is falsifiable. */
  writeFileSync(
    join(root, '.orgdown/activity', '1999-01-01.jsonl'),
    JSON.stringify({ at: '1999-01-01T09:00:00.000Z', app: 'com.example.yesterday', idle: false }),
  );

  const result = await runPlugin({ workspace: root, id: 'activity-digest' });

  const answer = result as unknown as { text: string; captures: string[] };
  assert.match(answer.text, /2 段，共 15 分钟/u);
  assert.equal(answer.captures.length, 1);
  const digest = answer.captures[0] ?? '';
  assert.match(digest, /09:00–09:05 com\.apple\.dt\.Xcode/u);
  assert.match(digest, /11:00–11:10 com\.apple\.Safari/u);
  assert.doesNotMatch(digest, /yesterday/u);
});

test('the example plugin says the day was empty rather than failing', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-activity-empty-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY), { recursive: true });
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  cpSync(ACTIVITY_EXAMPLE, join(root, PLUGINS_DIRECTORY, 'activity-digest'), { recursive: true });
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['activity-digest'] }),
  );

  const result = await runPlugin({ workspace: root, id: 'activity-digest' });

  const answer = result as unknown as { text: string; captures: string[] };
  assert.match(answer.text, /没有记到值得写的时段/u);
  assert.deepEqual(answer.captures, []);
});

test('the example plugin answers a capture, because it asked to be woken by one', async (t) => {
  const root = workspace(t);

  const outcomes = await runCaptureTriggers({
    workspace: root,
    capture: { id: 'entry-1', day: '2026-09-07', content: '买牛奶' },
  });

  assert.deepEqual(
    outcomes.map((outcome) => [outcome.id, outcome.result?.text]),
    [['word-count', '刚记下的这条有 3 个字。']],
  );
});

test('the example plugin says what is missing instead of guessing', async (t) => {
  const root = workspace(t);

  // No path and no capture: an answer a person can act on, not a crash and not
  // a made-up number.
  const result = await runPlugin({ workspace: root, id: 'word-count' });

  assert.equal(
    (result as { text: string }).text,
    '没有拿到文字：把这篇笔记打开，或者给它一个文件。',
  );
});

test('the example plugin reads the configuration the user gave it', async (t) => {
  /*
   * The whole point of the carrier (`ADR-0125` §5.2): the host does not know what
   * `unit` means — it stores a key/value pair and hands it over — and the plugin
   * is what turns it into behaviour. Written by hand here, because that is what
   * the file is for: a person can edit it in any editor.
   */
  const root = workspace(t);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'word-count', 'config.json'),
    JSON.stringify({ unit: 'words' }),
  );

  const result = await runPlugin({ workspace: root, id: 'word-count', path: 'notes/reading.org' });

  assert.deepEqual(result, {
    text: '15 words',
    writes: [],
    captures: [],
    creates: [],
    kept: [],
  });
});

test('the example plugin can produce a file, when the user asked for one', async (t) => {
  /*
   * `ADR-0140` and `ADR-0150`: the two halves of keeping one file up to date.
   * `save` in the configuration makes the plugin ask for the **same path twice**
   * — once as a creation and once as a write — and the application decides what
   * each of those means: the first run creates it, later runs refresh it because
   * the plugin produced it, and a path somebody else wrote is neither replaced
   * nor quietly rewritten (that decision is the application's; here, the bridge
   * proposes and writes nothing — `ADR-0036`).
   */
  const root = workspace(t);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'word-count', 'config.json'),
    JSON.stringify({ unit: '个字', save: 'journal/attachments' }),
  );
  /*
   * The **local** day, the one the application means (`ADR-0007`) — the same
   * expression the shipped plugin uses. This line used to be
   * `new Date().toISOString().slice(0, 10)`, copying the example's mistake, so
   * the two agreed with each other and neither agreed with the application.
   */
  const today = localDayOf(new Date().toISOString());
  const text = `# 字数\n\n${today}：15 个字\n`;

  const answer = await runPlugin({ workspace: root, id: 'word-count', path: 'notes/reading.org' });

  assert.deepEqual(answer, {
    text: '15 个字',
    writes: [{ path: 'journal/attachments/字数.md', content: text }],
    captures: [],
    creates: [{ path: 'journal/attachments/字数.md', text }],
    kept: [],
  });
  // The bridge proposed it; the file is still not there (`ADR-0036`).
  assert.equal(existsSync(join(root, 'journal/attachments/字数.md')), false);
});

test('the example plugin answers its daily turn, and the host decides when that is', async (t) => {
  /*
   * All three triggers in one shipped file, which is what makes the guide's
   * protocol an executable specification: a manual run, a capture, and a day
   * that has come round (`ADR-0136`). The cadence and the last-run marker are the
   * host's, so the fixture only has to say when it last ran.
   */
  const root = workspace(t);
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'word-count', 'last-run'),
    `${new Date(Date.now() - 86_400_000).toISOString()}\n`,
  );

  const outcomes = await runScheduleTriggers({ workspace: root });
  /*
   * The day the *application* means: the local one (`ADR-0007`). This assertion
   * is not decoration — it caught the shipped example computing
   * `toISOString().slice(0, 10)`, which in UTC+8 names yesterday until 08:00,
   * and the suite passed for the other sixteen hours of the day.
   */
  const day = localDayOf(new Date().toISOString());

  assert.equal(outcomes.length, 1);
  assert.match(outcomes[0]?.result?.text ?? '', /每天一次：今天是/u);
  assert.match(outcomes[0]?.result?.text ?? '', new RegExp(day, 'u'));
  // …and the same day does not run twice.
  assert.deepEqual(await runScheduleTriggers({ workspace: root }), []);
});
