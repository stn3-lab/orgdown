import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseIcs } from './ics.ts';
import { eventsFor, feedWindow, handleCalendarPublish } from './publish.ts';
import { readWorkspaceDocuments } from '../workspace/read-workspace.ts';

/** The moment every case here is generated at, so nothing depends on the clock. */
const NOW = new Date('2026-09-14T01:00:00.000Z');

/** When the fixture's files were last written, an hour before `NOW`. */
const WRITTEN = new Date('2026-09-14T00:00:00.000Z');

/** The window a subscriber is inside, in the days around `NOW`. */
const WINDOW = { from: '2026-09-01', to: '2026-10-01' };

/**
 * Builds a workspace with a plan, a promise, an appointment, a clock and one
 * record far enough away that a bounded feed has to drop it.
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspaceNow = (t: { after: (fn: () => void) => void }): string => {
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-publish-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, 'notes'), { recursive: true });
  writeFileSync(
    join(directory, 'notes', '周报.org'),
    [
      '#+TITLE: 周报',
      '',
      '* TODO 写完周报',
      '  SCHEDULED: <2026-09-18 Fri>',
      '  DEADLINE: <2026-09-21 Mon>',
      '',
      '* 会议记录',
      '  <2026-09-14 Mon 11:00-12:00> standup',
      '',
      '* 写作',
      '  :LOGBOOK:',
      '  CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15',
      '  :END:',
      '',
    ].join('\n'),
    'utf8',
  );
  writeFileSync(
    join(directory, 'notes', '很久以后.org'),
    ['#+TITLE: 很久以后', '', '* TODO 退休计划', '  DEADLINE: <2030-01-01 Tue>', ''].join('\n'),
    'utf8',
  );
  /*
   * The files say when they were written, because the feed does: a fixed
   * instant keeps these cases off the machine's clock (`mtime` would otherwise
   * be "now", and every assertion about a date would depend on when the suite
   * ran). It sits before the injected clock, as a file somebody edited earlier
   * would.
   */
  for (const name of ['周报.org', '很久以后.org']) {
    utimesSync(join(directory, 'notes', name), WRITTEN, WRITTEN);
  }
  return directory;
};

test('publishes a plan as a whole day', async (t) => {
  const documents = await readWorkspaceDocuments(workspaceNow(t));
  const events = eventsFor('planned', documents, WINDOW);

  assert.deepEqual(
    events.map((event) => [event.summary, event.day, event.startMinutes]),
    [['写完周报', '2026-09-18', null]],
  );
});

test('publishes a promise as its own feed, and nothing else', async (t) => {
  const documents = await readWorkspaceDocuments(workspaceNow(t));
  const events = eventsFor('deadline', documents, WINDOW);

  // The far-future deadline is outside the window: a feed is a calendar, not a
  // backup of a life.
  assert.deepEqual(
    events.map((event) => [event.summary, event.day]),
    [['写完周报', '2026-09-21']],
  );
});

test('publishes an appointment with the words of its own line', async (t) => {
  const documents = await readWorkspaceDocuments(workspaceNow(t));
  const events = eventsFor('event', documents, WINDOW);

  // A timestamp says when, never what: the what is the line it was written on.
  assert.deepEqual(
    events.map((event) => [event.summary, event.day, event.startMinutes, event.endMinutes]),
    [['standup', '2026-09-14', 11 * 60, 12 * 60]],
  );
});

test('hands a kept event back under the identity it arrived with', async (t) => {
  /*
   * `ADR-0148`: an event somebody kept from a subscribed feed carries the
   * feed's identifier in its drawer, and publishing hands **that** identity
   * back. Suffixing it with this workspace's domain would be a new event to
   * everybody already subscribed to the original — the round trip would double
   * one appointment instead of updating it (`ADR-0037` §3).
   */
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-publish-kept-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, 'journal', '2026'), { recursive: true });
  writeFileSync(
    join(directory, 'journal', '2026', '2026-09-14.org'),
    [
      '#+TITLE: 2026-09-14',
      '',
      '** 09:00 和 Sam 对一下排期',
      '   :PROPERTIES:',
      '   :ID: entry-1',
      '   :CREATED: 2026-09-14T01:00:00.000Z',
      '   :UPDATED: 2026-09-14T01:00:00.000Z',
      '   :CALENDAR_UID: meeting-1@example.com',
      '   :END:',
      '   <2026-09-14 Mon 09:00-09:30> 和 Sam 对一下排期',
      '',
    ].join('\n'),
    'utf8',
  );

  const documents = await readWorkspaceDocuments(directory);
  const [event] = eventsFor('event', documents, WINDOW);

  assert.equal(event?.globalUid, 'meeting-1@example.com');
  // And the record's own id is still there for everything else the feed says.
  assert.match(event?.uid ?? '', /^journal:entry-1:stamp:/u);

  // The wire, end to end: what a subscriber reads is the identity it already
  // knows, with none of this workspace's domain appended to it.
  const published = await handleCalendarPublish(
    { token: 'token-1', source: 'event' },
    { workspace: directory, token: 'token-1', now: NOW },
  );
  assert.equal(published.kind, 'calendar');
  assert.match(published.text, /^UID:meeting-1@example\.com$/mu);
  assert.doesNotMatch(published.text, /meeting-1@example\.com@/u);
});

test('publishes a clock interval against the work it was recorded on', async (t) => {
  const documents = await readWorkspaceDocuments(workspaceNow(t));
  const events = eventsFor('recorded', documents, WINDOW);

  assert.equal(events.length, 1);
  assert.equal(events[0]?.summary, '写作');
  assert.equal(events[0]?.day, '2026-09-14');
  assert.equal(events[0]?.startMinutes, 9 * 60 + 30);
  assert.equal(events[0]?.endMinutes, 10 * 60 + 45);
});

test('the window reaches a year back and two years on', () => {
  const window = feedWindow(new Date('2026-09-14T04:00:00.000Z'));

  assert.equal(window.from, '2025-09-13');
  assert.equal(window.to, '2028-09-13');
});

test('does not publish a planning date as if it were a meeting', async (t) => {
  /*
   * The same fact cannot be two events. `SCHEDULED: <2026-09-18 Fri>` is a date
   * the task carries and belongs to the plan feed; if the appointment feed read
   * it too, Friday would hold a meeting nobody arranged.
   */
  const documents = await readWorkspaceDocuments(workspaceNow(t));
  const summaries = eventsFor('event', documents, WINDOW).map((event) => event.summary);

  assert.deepEqual(summaries, ['standup']);
});

test('will not publish until a token names the address', async (t) => {
  const workspace = workspaceNow(t);

  const off = await handleCalendarPublish(
    { token: 'anything', source: 'event' },
    { workspace, token: null, now: NOW },
  );
  assert.equal(off.kind, 'json');
  assert.equal(off.status, 404);
  assert.match(JSON.stringify(off.body), /ORGDOWN_CALENDAR_TOKEN/);
});

test('answers a wrong token exactly like a missing feed', async (t) => {
  const wrong = await handleCalendarPublish(
    { token: 'guess', source: 'event' },
    { workspace: workspaceNow(t), token: 'k7Qp2', now: NOW },
  );

  // Confirming that a right address exists would be the one thing worth guessing
  // for.
  assert.equal(wrong.kind, 'json');
  assert.equal(wrong.status, 404);
  assert.deepEqual(wrong.body, { error: '没有这个地址。' });
});

test('says which name is wrong when it is the feed, not the token', async (t) => {
  const unknown = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'nonsense' },
    { workspace: workspaceNow(t), token: 'k7Qp2', now: NOW },
  );

  assert.equal(unknown.kind, 'json');
  assert.equal(unknown.status, 404);
});

test('refuses to answer from a service that has no workspace', async () => {
  const result = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'event' },
    { workspace: null, token: 'k7Qp2', now: NOW },
  );

  // A different problem with a different fix, so it is a different status.
  assert.equal(result.kind, 'json');
  assert.equal(result.status, 409);
  assert.match(JSON.stringify(result.body), /ORGDOWN_WORKSPACE/);
});

test('answers a subscriber that already has this version with 304', async (t) => {
  const workspace = workspaceNow(t);
  const first = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'event' },
    { workspace, token: 'k7Qp2', now: NOW, timeZone: 'Asia/Shanghai' },
  );
  assert.equal(first.kind, 'calendar');
  if (first.kind !== 'calendar') {
    return;
  }
  assert.equal(first.status, 200);
  assert.equal(parseIcs(first.text, WINDOW).events.length, 1);

  const again = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'event', ifNoneMatch: first.etag },
    { workspace, token: 'k7Qp2', now: NOW, timeZone: 'Asia/Shanghai' },
  );
  assert.equal(again.kind, 'calendar');
  assert.equal(again.status, 304);
  assert.equal(again.text, '');

  // And a file that changed gets a new validator, which is the only reason the
  // first one is worth sending.
  writeFileSync(
    join(workspace, 'notes', '周报.org'),
    ['#+TITLE: 周报', '', '* 会议记录', '  <2026-09-15 Tue 09:00-09:30> 站会', ''].join('\n'),
    'utf8',
  );
  const changed = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'event' },
    { workspace, token: 'k7Qp2', now: NOW, timeZone: 'Asia/Shanghai' },
  );
  assert.equal(changed.kind, 'calendar');
  if (changed.kind === 'calendar') {
    assert.notEqual(changed.etag, first.etag);
    assert.equal(parseIcs(changed.text, WINDOW).events[0]?.summary, '站会');
  }
});

/**
 * The UTC spelling `DTSTAMP` uses, to the second.
 * @param at - The instant.
 * @returns `YYYYMMDDTHHMMSSZ`.
 */
const stampOf = (at: Date): string => {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return (
    `${at.getUTCFullYear()}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}` +
    `T${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}${pad(at.getUTCSeconds())}Z`
  );
};

test('the same files a second later are the same document', async (t) => {
  const workspace = workspaceNow(t);
  const ask = (now: Date) =>
    handleCalendarPublish(
      { token: 'k7Qp2', source: 'event' },
      { workspace, token: 'k7Qp2', now, timeZone: 'Asia/Shanghai' },
    );

  /*
   * A subscriber polls on its own schedule, so two polls of the same files have
   * to be the same document — otherwise `If-None-Match` can never match and the
   * `304` in §3 of `ADR-0037` is unreachable in production, where the moment
   * the request arrived is the moment the feed was stamped with.
   */
  const first = await ask(NOW);
  const later = await ask(new Date(NOW.getTime() + 1000));
  assert.equal(first.kind, 'calendar');
  assert.equal(later.kind, 'calendar');
  if (first.kind !== 'calendar' || later.kind !== 'calendar') {
    return;
  }

  assert.equal(later.etag, first.etag);
  assert.equal(later.text, first.text);

  /*
   * And what it claims is a fact about the files rather than about the request:
   * the newest moment a file it publishes was written.
   */
  assert.match(first.text, new RegExp(`DTSTAMP:${stampOf(WRITTEN)}`));
});

test('a service that was not told the time is still a function of the files', async (t) => {
  const workspace = workspaceNow(t);
  // No `now` at all: the production path, where the answer used to depend on
  // which second the subscriber happened to poll in.
  const context = { workspace, token: 'k7Qp2', timeZone: 'Asia/Shanghai' };
  const first = await handleCalendarPublish({ token: 'k7Qp2', source: 'event' }, context);
  const second = await handleCalendarPublish({ token: 'k7Qp2', source: 'event' }, context);

  assert.equal(first.kind, 'calendar');
  assert.equal(second.kind, 'calendar');
  if (first.kind === 'calendar' && second.kind === 'calendar') {
    assert.equal(second.etag, first.etag);
  }
});

test('says when the file each record came from was written', async (t) => {
  const workspace = workspaceNow(t);
  const result = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'planned' },
    { workspace, token: 'k7Qp2', now: NOW, timeZone: 'Asia/Shanghai' },
  );
  assert.equal(result.kind, 'calendar');
  if (result.kind !== 'calendar') {
    return;
  }

  /*
   * `LAST-MODIFIED` is about the record, and the record is the file: before
   * this, only clocked work carried one, and it carried the moment the work
   * *ended* rather than the moment the line was written (`ADR-0037` §3).
   */
  assert.match(result.text, new RegExp(`LAST-MODIFIED:${stampOf(WRITTEN)}`));
  assert.equal(parseIcs(result.text, WINDOW).events[0]?.summary, '写完周报');
});

test('answers a subscriber that kept only the date', async (t) => {
  const workspace = workspaceNow(t);
  const ask = (ifModifiedSince: Date) =>
    handleCalendarPublish(
      { token: 'k7Qp2', source: 'event', ifModifiedSince },
      { workspace, token: 'k7Qp2', now: NOW, timeZone: 'Asia/Shanghai' },
    );

  const fresh = await ask(WRITTEN);
  assert.equal(fresh.kind, 'calendar');
  if (fresh.kind === 'calendar') {
    assert.equal(fresh.status, 304);
    assert.equal(fresh.text, '');
    // The date it answers with is the date it compared against.
    assert.equal(fresh.lastModified?.getTime(), WRITTEN.getTime());
  }

  // A copy older than the file is stale, and gets the document.
  const stale = await ask(new Date(WRITTEN.getTime() - 60_000));
  assert.equal(stale.kind, 'calendar');
  if (stale.kind === 'calendar') {
    assert.equal(stale.status, 200);
    assert.match(stale.text, /BEGIN:VCALENDAR/);
  }
});

test('lets a validator that did not match win over a date that did', async (t) => {
  /*
   * RFC 9110: `If-Modified-Since` is ignored when `If-None-Match` is present,
   * because a copy that carries a validator has already said which version it
   * holds — and a subscriber whose `ETag` differs is holding a stale copy even
   * if the date says otherwise.
   */
  const workspace = workspaceNow(t);
  const result = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'event', ifNoneMatch: 'W/"something-else"', ifModifiedSince: WRITTEN },
    { workspace, token: 'k7Qp2', now: NOW, timeZone: 'Asia/Shanghai' },
  );

  assert.equal(result.kind, 'calendar');
  if (result.kind === 'calendar') {
    assert.equal(result.status, 200);
  }
});

test('does not announce a modification in the future', async (t) => {
  const workspace = workspaceNow(t);
  /*
   * A file whose clock was wrong when it was written — restored from a backup,
   * or synced from a machine set a day ahead. RFC 9110 §8.8.2.1 forbids a
   * `Last-Modified` later than the answer itself, because a validator from the
   * future poisons every cache that reads it.
   */
  const ahead = new Date(NOW.getTime() + 86_400_000);
  utimesSync(join(workspace, 'notes', '周报.org'), ahead, ahead);

  const result = await handleCalendarPublish(
    { token: 'k7Qp2', source: 'event' },
    { workspace, token: 'k7Qp2', now: NOW, timeZone: 'Asia/Shanghai' },
  );

  assert.equal(result.kind, 'calendar');
  if (result.kind === 'calendar') {
    assert.equal(result.lastModified?.getTime(), NOW.getTime());
    // The document keeps the file's own claim: the calendar's data is dated by
    // the file, and this is an HTTP header rule rather than a calendar one.
    assert.match(result.text, new RegExp(`DTSTAMP:${stampOf(ahead)}`));
  }
});
