import { describe, expect, it, vi } from 'vitest';
import { createLinkCardBridge, type LinkCardBridge } from './link-card-bridge';
import type { FetchLike } from './agent-bridge';

/** A bridge that answers with one response. */
const bridgeAnswering = (
  status: number,
  body: string,
): { readonly bridge: LinkCardBridge; readonly fetchImpl: FetchLike } => {
  const fetchImpl = vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  }));
  return { bridge: createLinkCardBridge('', fetchImpl), fetchImpl };
};

describe('createLinkCardBridge', () => {
  it('asks the bridge what the address is called, and only that', async () => {
    const { bridge, fetchImpl } = bridgeAnswering(
      200,
      JSON.stringify({ title: '一篇报道', host: 'example.com' }),
    );

    await expect(bridge.title('https://example.com/a')).resolves.toEqual({
      title: '一篇报道',
      host: 'example.com',
      error: null,
    });
    expect(fetchImpl).toHaveBeenCalledWith('/links/title', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/a' }),
    });
  });

  it('passes on the sentence when the page has no title', async () => {
    // The route answers 200 here: nothing went wrong, the page simply does not
    // say what it is called, and the reader is owed that sentence.
    const { bridge } = bridgeAnswering(
      200,
      JSON.stringify({ title: null, host: 'example.com', error: '那个页面没有标题。' }),
    );

    await expect(bridge.title('https://example.com/a')).resolves.toEqual({
      title: null,
      host: 'example.com',
      error: '那个页面没有标题。',
    });
  });

  it('passes on the sentence when the address was never fetchable', async () => {
    const { bridge } = bridgeAnswering(400, JSON.stringify({ error: '只取 http 或 https 的地址。' }));

    await expect(bridge.title('file:///etc/passwd')).resolves.toEqual({
      title: null,
      host: '',
      error: '只取 http 或 https 的地址。',
    });
  });

  it('says so when the service itself did not answer', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    const bridge = createLinkCardBridge('', fetchImpl as unknown as FetchLike);

    await expect(bridge.title('https://example.com/a')).resolves.toEqual({
      title: null,
      host: '',
      error: '没能连上本机的服务，标题没有取到。',
    });
  });

  it('does not draw a card out of an answer it cannot read', async () => {
    const { bridge } = bridgeAnswering(200, '<html>not json</html>');

    await expect(bridge.title('https://example.com/a')).resolves.toEqual({
      title: null,
      host: '',
      error: '标题没有取到，服务回了一句读不懂的话。',
    });
  });

  it('never throws: a card that could not be read is not a broken program', async () => {
    const { bridge } = bridgeAnswering(500, JSON.stringify({}));

    const answer = await bridge.title('https://example.com/a').catch((cause: unknown) => cause);

    expect(answer).toEqual({
      title: null,
      host: '',
      error: '服务回了 500，标题没有取到。',
    });
  });
});
