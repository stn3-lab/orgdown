import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleCalendarFeed, type FetchLike } from './feed.ts';

const WINDOW = { from: '2026-09-01', to: '2026-10-01' };

/** A feed, as a server would send it. */
const CALENDAR = [
  'BEGIN:VCALENDAR',
  'X-WR-CALNAME:工作',
  'BEGIN:VEVENT',
  'UID:standup@example.com',
  'SUMMARY:每日站会',
  'DTSTART:20260914T093000',
  'DTEND:20260914T094500',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

/** A fetch that answers with a fixed document. */
const answering = (text: string, status = 200): FetchLike => async () => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => text,
  headers: { get: () => null },
});

/** A fetch that fails the way an unreachable host does. */
const failing = (error: Error): FetchLike => async () => {
  throw error;
};

describe('handleCalendarFeed', () => {
  it('reads a feed and answers with its events', async () => {
    const result = await handleCalendarFeed(
      { url: 'https://example.com/work.ics', ...WINDOW },
      { fetchImpl: answering(CALENDAR) },
    );

    assert.equal(result.status, 200);
    const body = result.body as { name: string; events: readonly { summary: string }[] };
    assert.equal(body.name, '工作');
    assert.equal(body.events[0]?.summary, '每日站会');
  });

  it('refuses anything that is not an http(s) address', async () => {
    // A `file:` URL would make this service read the user's disk on the strength
    // of a link (ADR-0023's boundary).
    for (const url of ['file:///etc/passwd', 'ftp://example.com/x.ics', 'not a url']) {
      const result = await handleCalendarFeed({ url, ...WINDOW }, { fetchImpl: answering(CALENDAR) });
      assert.equal(result.status, 400, url);
    }
  });

  it('refuses a request that is missing its window, or asks for too long a one', async () => {
    const missing = await handleCalendarFeed({ url: 'https://example.com/a.ics' });
    assert.equal(missing.status, 400);

    const tooLong = await handleCalendarFeed(
      { url: 'https://example.com/a.ics', from: '2020-01-01', to: '2026-01-01' },
      { fetchImpl: answering(CALENDAR) },
    );
    assert.equal(tooLong.status, 400);

    const backwards = await handleCalendarFeed(
      { url: 'https://example.com/a.ics', from: '2026-10-01', to: '2026-09-01' },
      { fetchImpl: answering(CALENDAR) },
    );
    assert.equal(backwards.status, 400);
  });

  it('says the address needs attention when it refuses', async () => {
    const result = await handleCalendarFeed(
      { url: 'https://example.com/private.ics', ...WINDOW },
      { fetchImpl: answering('', 404) },
    );

    assert.equal(result.status, 502);
    assert.match(String((result.body as { error: string }).error), /404/);
  });

  it('says it could not reach the address, or that it timed out', async () => {
    const unreachable = await handleCalendarFeed(
      { url: 'https://example.com/a.ics', ...WINDOW },
      { fetchImpl: failing(new TypeError('fetch failed')) },
    );
    assert.match(String((unreachable.body as { error: string }).error), /连不上/);

    const timeout = new Error('timed out');
    timeout.name = 'TimeoutError';
    const slow = await handleCalendarFeed(
      { url: 'https://example.com/a.ics', ...WINDOW },
      { fetchImpl: failing(timeout) },
    );
    assert.match(String((slow.body as { error: string }).error), /超时/);
  });

  it('refuses a page that is not a calendar, and a document that is far too big', async () => {
    const notACalendar = await handleCalendarFeed(
      { url: 'https://example.com/index.html', ...WINDOW },
      { fetchImpl: answering('<html>hello</html>') },
    );
    assert.equal(notACalendar.status, 502);
    assert.match(String((notACalendar.body as { error: string }).error), /BEGIN:VCALENDAR/);

    const huge = await handleCalendarFeed(
      { url: 'https://example.com/huge.ics', ...WINDOW },
      { fetchImpl: answering(`BEGIN:VCALENDAR${'x'.repeat(4_100_000)}`) },
    );
    assert.equal(huge.status, 502);
    assert.match(String((huge.body as { error: string }).error), /太大/);
  });
});
