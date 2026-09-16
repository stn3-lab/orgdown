import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { FetchLike } from '../calendar/feed.ts';
import { handleLinkTitle, titleOf } from './title.ts';

/** A fetch that answers with a fixed document. */
const answering = (
  text: string,
  options: { readonly status?: number; readonly type?: string | null } = {},
): FetchLike => async () => ({
  ok: (options.status ?? 200) >= 200 && (options.status ?? 200) < 300,
  status: options.status ?? 200,
  text: async () => text,
  headers: { get: (name) => (name.toLowerCase() === 'content-type' ? (options.type ?? 'text/html') : null) },
});

/** A fetch that fails the way an unreachable host does. */
const failing = (error: Error): FetchLike => async () => {
  throw error;
};

describe('handleLinkTitle', () => {
  it('answers with the page’s title and host', async () => {
    const result = await handleLinkTitle(
      { url: 'https://example.com/a/b' },
      { fetchImpl: answering('<html><head><title> 间隔重复 &amp; 复习 </title></head></html>') },
    );

    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { title: '间隔重复 & 复习', host: 'example.com' });
  });

  it('refuses anything that is not an http(s) address', async () => {
    for (const url of ['file:///etc/passwd', 'javascript:alert(1)', 'notes/x.org', '', 42]) {
      const result = await handleLinkTitle({ url });
      assert.equal(result.status, 400, `${String(url)} should be refused`);
    }
  });

  it('says what happened when there is no title to be had', async () => {
    const noTitle = await handleLinkTitle(
      { url: 'https://example.com/' },
      { fetchImpl: answering('<html><body>hi</body></html>') },
    );
    assert.deepEqual(noTitle.body, {
      title: null,
      host: 'example.com',
      error: '那个页面没有标题。',
    });

    const notHtml = await handleLinkTitle(
      { url: 'https://example.com/file.pdf' },
      { fetchImpl: answering('%PDF-1.7', { type: 'application/pdf' }) },
    );
    assert.equal((notHtml.body as { error: string }).error, '那个地址不是网页。');

    const refused = await handleLinkTitle(
      { url: 'https://example.com/' },
      { fetchImpl: answering('nope', { status: 503 }) },
    );
    assert.equal((refused.body as { error: string }).error, '那个地址回了 503。');

    const unreachable = await handleLinkTitle(
      { url: 'https://example.com/' },
      { fetchImpl: failing(new Error('ECONNREFUSED')) },
    );
    assert.equal((unreachable.body as { error: string }).error, '没能连上那个地址。');
  });

  it('refuses a page too large to be read for a title', async () => {
    // The cap is about somebody else's document: a title lives in the first few
    // kilobytes, and reading half a megabyte of anything is already generous.
    const huge = `<title>大</title>${'x'.repeat(500_001)}`;
    const result = await handleLinkTitle({ url: 'https://example.com/' }, { fetchImpl: answering(huge) });

    assert.equal((result.body as { error: string }).error, '那个页面太大了，没有读完。');
  });
});

describe('titleOf', () => {
  it('takes the first title, tidies its whitespace and decodes what it carries', () => {
    assert.equal(titleOf('<title>A\n  B</title><title>C</title>'), 'A B');
    assert.equal(titleOf('<title>&#39;quoted&#39;</title>'), "'quoted'");
    assert.equal(titleOf('<title>   </title>'), null);
    assert.equal(titleOf('<html></html>'), null);
  });
});
