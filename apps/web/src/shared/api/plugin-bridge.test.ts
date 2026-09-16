import { describe, expect, it, vi } from 'vitest';
import { createPluginBridge } from './plugin-bridge';

/** A bridge answering one route with one body. */
const bridgeWith = (status: number, body: unknown) =>
  createPluginBridge(
    '',
    vi.fn(async () => ({ ok: status < 400, status, text: async () => JSON.stringify(body) })),
  );

describe('the plugin bridge', () => {
  it('answers with the plugins, and with the folders that are not ones', async () => {
    const bridge = bridgeWith(200, { plugins: [{ id: 'word-count', enabled: true }] });

    /*
     * The listing is one shape from every route (`ADR-0193`). A bridge that
     * answered the older shape has no such list, which is why the folders are
     * read defensively — but this one sent none, and none is what it becomes.
     */
    await expect(bridge.list()).resolves.toEqual({
      value: { plugins: [{ id: 'word-count', enabled: true }], unreadable: [] },
    });
  });

  it('keeps the folders the host could not read', async () => {
    const bridge = bridgeWith(200, {
      plugins: [],
      unreadable: [{ folder: 'half-written', error: '声明了 capture 就要同时声明 workspace:read。' }],
    });

    await expect(bridge.list()).resolves.toEqual({
      value: {
        plugins: [],
        unreadable: [
          { folder: 'half-written', error: '声明了 capture 就要同时声明 workspace:read。' },
        ],
      },
    });
  });

  it('hands back the sentence the bridge refused with', async () => {
    const bridge = bridgeWith(403, { error: '这个请求不是来自本机的窗口。' });

    await expect(bridge.setEnabled('word-count', true)).resolves.toEqual({
      error: '这个请求不是来自本机的窗口。',
    });
  });

  it('turns a bridge that is not there into a sentence, not an exception', async () => {
    /*
     * The common case: the application runs without the local bridge, and a
     * settings dialog that threw would take the whole page with it.
     */
    const bridge = createPluginBridge(
      '',
      vi.fn(async () => {
        throw new Error('Failed to fetch');
      }),
    );

    const reply = await bridge.run('word-count');
    expect('error' in reply && reply.error).toMatch(/Failed to fetch/u);
    expect('error' in reply ? reply.error : '').toMatch(/本机桥接/u);
  });

  it('runs one plugin over a path only when it was given one', async () => {
    const bodies: unknown[] = [];
    const fetchMock = vi.fn(
      async (_url: string, init?: { readonly body?: string }): Promise<{
        readonly ok: boolean;
        readonly status: number;
        readonly text: () => Promise<string>;
      }> => {
        bodies.push(init?.body === undefined ? undefined : (JSON.parse(init.body) as unknown));
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ text: 'ok', writes: [], captures: [] }),
        };
      },
    );
    const bridge = createPluginBridge('', fetchMock);

    await bridge.run('word-count');
    await bridge.run('word-count', 'notes/reading.org');

    expect(bodies[0]).toEqual({ id: 'word-count' });
    expect(bodies[1]).toEqual({
      id: 'word-count',
      path: 'notes/reading.org',
    });
  });
});
