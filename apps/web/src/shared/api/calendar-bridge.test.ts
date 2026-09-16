import { describe, expect, it, vi } from 'vitest';
import { createCalendarBridge, type FetchLike } from './calendar-bridge';

/**
 * Builds a fetch stub returning one response.
 * @param response - Status and body to answer with.
 * @returns The stub.
 */
const fetchReturning = (response: { status: number; body: string }) =>
  vi.fn(async () => ({
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    text: async () => response.body,
  })) as unknown as FetchLike;

/** The window every call in this file asks for. */
const window_ = { from: '2026-09-01', to: '2026-10-01' };

const callArgs = (fetchImpl: FetchLike) =>
  (fetchImpl as unknown as { mock: { calls: [string, { method: string; body: string }][] } }).mock
    .calls[0];

describe('read', () => {
  it('posts the address and the window, and returns what the feed held', async () => {
    const fetchImpl = fetchReturning({
      status: 200,
      body: JSON.stringify({
        name: '工作',
        events: [
          {
            uid: 'meeting-1',
            summary: '周会',
            location: null,
            description: null,
            day: '2026-09-14',
            startMinutes: 540,
            endMinutes: 600,
          },
        ],
        truncated: false,
      }),
    });

    const read = await createCalendarBridge('', fetchImpl).read(
      'https://example.com/work.ics',
      window_,
    );

    expect(read).toEqual({
      feed: {
        name: '工作',
        events: [
          {
            uid: 'meeting-1',
            summary: '周会',
            location: null,
            description: null,
            day: '2026-09-14',
            startMinutes: 540,
            endMinutes: 600,
          },
        ],
        truncated: false,
      },
    });

    const [url, init] = callArgs(fetchImpl);
    expect(url).toBe('/calendar/feed');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      url: 'https://example.com/work.ics',
      from: '2026-09-01',
      to: '2026-10-01',
    });
  });

  it('carries the bridge\'s own explanation back to the user', async () => {
    // The message is written where the address was known, which is the bridge:
    // "只支持 http(s) 地址" can only be said by the side that read the address.
    const fetchImpl = fetchReturning({
      status: 400,
      body: JSON.stringify({ error: '只支持 http(s) 的订阅地址。' }),
    });

    await expect(createCalendarBridge('', fetchImpl).read('file:///tmp/x.ics', window_)).resolves.toEqual(
      { error: '只支持 http(s) 的订阅地址。' },
    );
  });

  it('says so when the bridge answers with something that is not JSON', async () => {
    const fetchImpl = fetchReturning({ status: 200, body: 'not json' });

    await expect(
      createCalendarBridge('', fetchImpl).read('https://example.com/w.ics', window_),
    ).resolves.toEqual({
      feed: { name: null, events: [], truncated: false },
    });
  });

  it('reports a bridge that is not running as the thing to fix', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as FetchLike;

    const read = await createCalendarBridge('', fetchImpl).read(
      'https://example.com/work.ics',
      window_,
    );

    expect(read).toEqual({
      error: '连不上本地 agent 桥接：订阅日历由它去读（见 docs/guides/ui-probes.md）。',
    });
  });

  it('reads a failure with no explanation as a bridge that is not there', async () => {
    // A dev server with no API behind it answers 404 with no body; "读订阅日历
    // 失败（404）" would leave the user with nothing to do about it.
    const fetchImpl = fetchReturning({ status: 502, body: '' });

    await expect(
      createCalendarBridge('', fetchImpl).read('https://example.com/w.ics', window_),
    ).resolves.toEqual({
      error:
        '连不上本地 agent 桥接：订阅日历由它去读（见 docs/guides/ui-probes.md）。这一次它返回了 502，没有说明原因。',
    });
  });
});

describe('listFeeds', () => {
  it('asks the service for the addresses, and says whether publishing is on', async () => {
    // The token is the service's, so the page cannot build these addresses on its
    // own: it asks for them, which is also what keeps the token out of the app.
    const fetchImpl = fetchReturning({
      status: 200,
      body: JSON.stringify({
        enabled: true,
        source: 'workspace',
        lan: { enabled: false, address: null },
        feeds: [
          {
            source: 'event',
            name: 'OrgDown · 日程',
            description: '写在文件里的约定',
            url: 'http://127.0.0.1:3000/calendar/k7Qp2/event.ics',
          },
        ],
      }),
    });

    const answer = await createCalendarBridge('', fetchImpl).listFeeds();

    expect(answer).toEqual({
      feeds: {
        enabled: true,
        source: 'workspace',
        lan: { enabled: false, address: null },
        feeds: [
          {
            source: 'event',
            name: 'OrgDown · 日程',
            description: '写在文件里的约定',
            url: 'http://127.0.0.1:3000/calendar/k7Qp2/event.ics',
          },
        ],
      },
    });
    expect(callArgs(fetchImpl)[0]).toBe('/calendar/feeds');
  });

  it('reads an empty answer as publishing being off', async () => {
    const fetchImpl = fetchReturning({
      status: 200,
      body: JSON.stringify({ enabled: false, feeds: [] }),
    });

    await expect(createCalendarBridge('', fetchImpl).listFeeds()).resolves.toEqual({
      feeds: { enabled: false, source: 'off', lan: { enabled: false, address: null }, feeds: [] },
    });
  });

  it('says the bridge is missing when nothing answers', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as FetchLike;

    await expect(createCalendarBridge('', fetchImpl).listFeeds()).resolves.toEqual({
      error: '连不上本地 agent 桥接：发布地址由它给出（见 docs/guides/ui-probes.md）。',
    });
  });
});

describe('setPublishing', () => {
  it('posts the switch and returns the state that resulted', async () => {
    // The answer, not the request, is what the dialog draws: the service may be
    // controlled by its environment, and then it says so instead of obeying.
    const fetchImpl = fetchReturning({
      status: 200,
      body: JSON.stringify({
        enabled: true,
        source: 'env',
        lan: { enabled: false, address: null },
        feeds: [
          {
            source: 'event',
            name: 'OrgDown · 日程',
            description: '写在文件里的约定',
            url: 'http://127.0.0.1:3000/calendar/from-the-env/event.ics',
          },
        ],
      }),
    });

    const answer = await createCalendarBridge('', fetchImpl).setPublishing({ enabled: false });

    expect(answer).toEqual({
      feeds: {
        enabled: true,
        source: 'env',
        lan: { enabled: false, address: null },
        feeds: [
          {
            source: 'event',
            name: 'OrgDown · 日程',
            description: '写在文件里的约定',
            url: 'http://127.0.0.1:3000/calendar/from-the-env/event.ics',
          },
        ],
      },
    });

    const [url, init] = callArgs(fetchImpl);
    expect(url).toBe('/calendar/publish');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ enabled: false });
  });

  it('carries the bridge\u2019s explanation when there is nowhere to remember the switch', async () => {
    const fetchImpl = fetchReturning({
      status: 409,
      body: JSON.stringify({ error: '这个服务还不知道你的工作区在哪。' }),
    });

    await expect(
      createCalendarBridge('', fetchImpl).setPublishing({ enabled: true }),
    ).resolves.toEqual({ error: '这个服务还不知道你的工作区在哪。' });
  });
});
