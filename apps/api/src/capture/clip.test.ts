import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clipEntryText, handleClip, sameSecret } from './clip.ts';
import type { JournalCaptureOptions } from './journal-capture.ts';

/**
 * A clip from a page (`ADR-0249`).
 *
 * The route is the one door a **page** may knock on, and what makes that
 * acceptable is the token: everything here is about that word and what happens
 * around it — including the order, because a caller without the token must learn
 * nothing about the route at all.
 */

/** A workspace with a token, and a writer that remembers what it was asked. */
const clipContext = (token: string | null = 'a'.repeat(32)) => {
  const written: JournalCaptureOptions[] = [];
  return {
    written,
    context: {
      workspace: '/tmp/orgdown-clip-test',
      readToken: async () => token,
      capture: async (options: JournalCaptureOptions) => {
        written.push(options);
        return { id: 'entry-1', bucket: 'journal/2026/2026-09-17.org', createdAt: '2026-09-17T01:00:00.000Z' };
      },
    },
  };
};

test('a clip with the right token becomes one entry with its source in it', async () => {
  const { context, written } = clipContext();

  const result = await handleClip(
    {
      token: 'a'.repeat(32),
      url: 'https://example.com/page',
      title: '一个页面',
      text: '  选中的那段话  ',
    },
    context,
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    id: 'entry-1',
    bucket: 'journal/2026/2026-09-17.org',
    createdAt: '2026-09-17T01:00:00.000Z',
  });
  assert.deepEqual(written, [
    {
      workspace: '/tmp/orgdown-clip-test',
      text: '[[https://example.com/page][一个页面]]\n选中的那段话',
      context: { sourceUrl: 'https://example.com/page', capturedWindow: '一个页面' },
    },
  ]);
});

test('without the token nothing is written, and nothing is said about the route', async () => {
  /*
   * The falsifiable half: take the token check out and this writer is called.
   * The body is deliberately *broken* as well — a wrong URL, a missing title —
   * because the order is the decision: a caller without the token must not be
   * able to tell a malformed request from a well-formed one, nor learn whether
   * this workspace has clipping set up at all.
   */
  for (const body of [
    { url: 'not a url' },
    { token: '', url: 'not a url' },
    { token: 'wrong', url: 'not a url' },
  ]) {
    const { context, written } = clipContext();
    const result = await handleClip(body, context);

    assert.equal(result.status, 403);
    assert.match((result.body as { error: string }).error, /剪藏令牌不对/u);
    assert.deepEqual(written, []);
  }
});

test('a workspace with no token refuses everyone, including a plausible guess', async () => {
  const { context, written } = clipContext(null);

  const result = await handleClip(
    { token: 'a'.repeat(32), url: 'https://example.com/page' },
    context,
  );

  assert.equal(result.status, 403);
  assert.deepEqual(written, []);
});

test('the token check is a comparison of secrets, not of truthiness', () => {
  assert.equal(sameSecret('abc', 'abc'), true);
  assert.equal(sameSecret('abc', 'abd'), false);
  // Different lengths are different, and `timingSafeEqual` would refuse them.
  assert.equal(sameSecret('abc', 'abcd'), false);
  assert.equal(sameSecret('', ''), true);
});

test('what a page may not clip is refused after the token, not before', async () => {
  const { context, written } = clipContext();

  const javascript = await handleClip(
    { token: 'a'.repeat(32), url: 'javascript:alert(1)' },
    context,
  );
  assert.equal(javascript.status, 400);
  assert.match((javascript.body as { error: string }).error, /只收 http 或 https/u);

  const nonsense = await handleClip({ token: 'a'.repeat(32), url: '并不是地址' }, context);
  assert.equal(nonsense.status, 400);

  const tooLong = await handleClip(
    { token: 'a'.repeat(32), url: 'https://example.com', text: 'x'.repeat(20_001) },
    context,
  );
  assert.equal(tooLong.status, 400);
  assert.match((tooLong.body as { error: string }).error, /太长了/u);

  assert.deepEqual(written, []);
});

test('a clip with no workspace to write into says so', async () => {
  const result = await handleClip(
    { token: 'a'.repeat(32), url: 'https://example.com' },
    {
      workspace: null,
      readToken: async () => 'a'.repeat(32),
      capture: async () => {
        throw new Error('should not be called');
      },
    },
  );

  assert.equal(result.status, 409);
});

test('the entry a clip becomes puts the source where a reader can follow it', () => {
  // A page with a title: an Org link with that label.
  assert.equal(
    clipEntryText('https://example.com/a', '标题', ''),
    '[[https://example.com/a][标题]]',
  );
  // A page without one: the address alone is still a link.
  assert.equal(clipEntryText('https://example.com/a', '   ', ''), '[[https://example.com/a]]');
  // A selection becomes the body under the headline, where Org reads it.
  assert.equal(
    clipEntryText('https://example.com/a', '标题', '第一段\n第二段'),
    '[[https://example.com/a][标题]]\n第一段\n第二段',
  );
  // Brackets would end the link early: the label drops them, the address encodes them.
  assert.equal(
    clipEntryText('https://example.com/a[1]', 'a]b[c', ''),
    '[[https://example.com/a%5B1%5D][abc]]',
  );
});
