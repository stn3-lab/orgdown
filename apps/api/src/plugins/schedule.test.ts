import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PLUGINS_DIRECTORY } from './registry.ts';
import { isDue, localDayOf, pluginLastRunPath, readLastRun, writeLastRun } from './schedule.ts';

/** A workspace with one plugin folder. */
const workspace = (t: { after: (fn: () => void) => void }): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-plugin-schedule-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY, 'orgdown-srs'), { recursive: true });
  return root;
};

test('a day is due when the local day changed, and not before', () => {
  /*
   * Local days, not hours-since: "每天一次" that drifts to 23:47 is not what
   * anybody means (`ADR-0136` §3). A moment on another calendar day is due even
   * if only minutes have passed, and the same day never is, however long it has
   * been.
   */
  const late = new Date(2026, 8, 16, 23, 59);
  const early = new Date(2026, 8, 17, 0, 1);
  assert.equal(isDue('day', late.toISOString(), early), true);
  assert.equal(isDue('day', new Date(2026, 8, 16, 7, 0).toISOString(), late), false);
  /*
   * A marker from a *later* day — a clock that moved back, or a file somebody
   * wrote — is still a different day, and running once is the safe reading.
   */
  assert.equal(isDue('day', early.toISOString(), late), true);
  // A month boundary is still a day.
  assert.equal(
    isDue('day', new Date(2026, 8, 30, 22, 0).toISOString(), new Date(2026, 9, 1, 6, 0)),
    true,
  );
});

test('a week needs seven local days', () => {
  const day = (offset: number): Date => new Date(2026, 8, 16 + offset, 9, 0);
  assert.equal(isDue('week', day(0).toISOString(), day(6)), false);
  assert.equal(isDue('week', day(0).toISOString(), day(7)), true);
  assert.equal(isDue('week', day(0).toISOString(), day(30)), true);
});

test('a plugin that never ran is due, and one with an unreadable marker too', () => {
  const now = new Date(2026, 8, 16, 9, 0);

  /*
   * The marker is written when a plugin is enabled (`ADR-0136` §4), so "no
   * marker" means somebody deleted it — and one extra run is a cheaper failure
   * than a schedule that silently stops.
   */
  assert.equal(isDue('day', null, now), true);
  assert.equal(isDue('day', 'not a timestamp', now), true);
});

test('localDayOf is the day the user lives in, not the day in UTC', () => {
  // 23:30 local on the 16th is the 16th here even where UTC has already moved on.
  const evening = new Date(2026, 8, 16, 23, 30);
  assert.equal(localDayOf(evening), '2026-09-16');
});

test('the last run is written beside the plugin, and reads back', async (t) => {
  const root = workspace(t);
  const at = new Date(2026, 8, 16, 8, 0);

  assert.equal(await readLastRun(root, 'orgdown-srs'), null);
  await writeLastRun(root, 'orgdown-srs', at);

  assert.equal(pluginLastRunPath('orgdown-srs'), '.orgdown/plugins/orgdown-srs/last-run');
  assert.equal(readFileSync(join(root, pluginLastRunPath('orgdown-srs')), 'utf8'), `${at.toISOString()}\n`);
  assert.equal(await readLastRun(root, 'orgdown-srs'), at.toISOString());
  // A bridge with no folder has nothing to read and nothing to complain about.
  assert.equal(await readLastRun(null, 'orgdown-srs'), null);
});
