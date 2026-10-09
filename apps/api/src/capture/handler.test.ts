import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleCapture, type CaptureContext } from './handler.ts';
import type { JournalCaptureOptions } from './journal-capture.ts';

/** A writer that records what it was asked to do and answers a fixed outcome. */
const writer = () => {
  const calls: JournalCaptureOptions[] = [];
  return {
    calls,
    context: {
      workspace: '/notes',
      capture: async (options: JournalCaptureOptions) => {
        calls.push(options);
        return { id: 'entry-1', bucket: 'journal/2026/2026-09-07.org', createdAt: options.now ?? 'now' };
      },
    } satisfies CaptureContext,
  };
};

test('stores a capture and says where it landed', async () => {
  const { calls, context } = writer();

  const result = await handleCapture({ text: '想法' }, context);

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    id: 'entry-1',
    bucket: 'journal/2026/2026-09-07.org',
    createdAt: 'now',
  });
  assert.deepEqual(calls, [
    {
      workspace: '/notes',
      text: '想法',
      context: {
        sourceUrl: null,
        capturedFrom: null,
        capturedApp: null,
        capturedWindow: null,
      },
    },
  ]);
});

test('hands the context over as it arrived', async () => {
  const { calls, context } = writer();

  await handleCapture(
    {
      text: '想法',
      sourceUrl: 'https://example.test/a',
      capturedFrom: 'orgdown://journal/8a1b',
      capturedApp: 'com.apple.Safari',
      capturedWindow: '一篇论文',
    },
    context,
  );

  assert.deepEqual(calls[0]?.context, {
    sourceUrl: 'https://example.test/a',
    capturedFrom: 'orgdown://journal/8a1b',
    capturedApp: 'com.apple.Safari',
    capturedWindow: '一篇论文',
  });
});

test('refuses a capture with no text', async () => {
  const { calls, context } = writer();

  const result = await handleCapture({ text: '   ' }, context);

  assert.equal(result.status, 400);
  assert.match(JSON.stringify(result.body), /text must be a non-empty string/);
  assert.deepEqual(calls, []);
});

test('refuses a capture bigger than a capture', async () => {
  const { context } = writer();

  const result = await handleCapture({ text: 'x'.repeat(20_001) }, context);

  assert.equal(result.status, 400);
  assert.match(JSON.stringify(result.body), /at most 20000 characters/);
});

test('refuses context fields that are not strings', async () => {
  const { context } = writer();

  const result = await handleCapture({ text: '想法', capturedApp: 7 }, context);

  assert.equal(result.status, 400);
  assert.match(JSON.stringify(result.body), /capturedApp must be a string/);
});

test('says so when there is nowhere to write', async () => {
  const result = await handleCapture({ text: '想法' }, {
    workspace: null,
    capture: async () => {
      throw new Error('never reached');
    },
  });

  assert.equal(result.status, 409);
  assert.match(JSON.stringify(result.body), /ORGDOWN_WORKSPACE/);
  /*
   * And it says so the way the refusal beside it does (`ADR-0259`): the same
   * situation answered in two languages is a sentence nobody can look for.
   */
  assert.match(JSON.stringify(result.body), /工作区/);
});

test('reports a failed write with the reason, not as a crash', async () => {
  const result = await handleCapture({ text: '想法' }, {
    workspace: '/notes',
    capture: async () => {
      throw new Error('EACCES: permission denied');
    },
  });

  assert.equal(result.status, 500);
  assert.match(JSON.stringify(result.body), /permission denied/);
});
