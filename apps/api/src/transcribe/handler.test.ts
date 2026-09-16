import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleTranscribe, isTranscribablePath, type TranscribeContext } from './handler.ts';

/** A configured endpoint whose transcriber answers a fixed text. */
const context = (overrides: Partial<TranscribeContext> = {}): TranscribeContext => ({
  workspace: '/notes',
  isConfigured: true,
  transcribe: async () => '今天和团队讨论了排期。',
  ...overrides,
});

test('answers with the transcript', async () => {
  const result = await handleTranscribe(
    { path: 'journal/attachments/voice.webm' },
    context(),
  );

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { text: '今天和团队讨论了排期。' });
});

test('transcribes only attachments', async () => {
  // The program is the user's; handing it their notes would be a surprise.
  for (const path of [
    'journal/2026/2026-09-14.org',
    'notes/ideas.org',
    'journal/attachments/../2026/2026-09-14.org',
    '/etc/passwd',
    'journal/attachments/',
  ]) {
    const result = await handleTranscribe({ path }, context());
    assert.equal(result.status, 400, `expected ${path} to be refused`);
  }
  assert.equal(isTranscribablePath('journal/attachments/a.webm'), true);
});

test('says how to configure a transcriber when there is none', async () => {
  const result = await handleTranscribe(
    { path: 'journal/attachments/a.webm' },
    context({ isConfigured: false }),
  );

  assert.equal(result.status, 503);
  /*
   * The sentence names the place a user of the packaged application can act on
   * (`ADR-0164`): an environment variable is not something somebody who opened
   * the app by clicking an icon can set.
   */
  assert.match(JSON.stringify(result.body), /设置/);
  assert.match(JSON.stringify(result.body), /音频不会发到任何地方|音频不会/);
});

test('says there is nowhere to read from when no workspace is configured', async () => {
  const result = await handleTranscribe(
    { path: 'journal/attachments/a.webm' },
    context({ workspace: null }),
  );

  assert.equal(result.status, 409);
  assert.match(JSON.stringify(result.body), /ORGDOWN_WORKSPACE/);
});

test('reports a missing file as missing, not as a broken transcriber', async () => {
  const result = await handleTranscribe(
    { path: 'journal/attachments/gone.webm' },
    context({ transcribe: async () => null }),
  );

  assert.equal(result.status, 404);
});

test('passes on why the program failed', async () => {
  const result = await handleTranscribe(
    { path: 'journal/attachments/a.webm' },
    context({
      transcribe: async () => {
        throw new Error('model file not found');
      },
    }),
  );

  assert.equal(result.status, 502);
  assert.match(JSON.stringify(result.body), /model file not found/);
});

test('says why no engine was chosen, when the reason is not "nothing configured"', async () => {
  /*
   * `ADR-0185`: two plugins claiming the port is a question for the user, and the
   * answer is the sentence the resolver wrote — not the "go and configure a
   * program" sentence, which would send them to a screen that is not the problem.
   */
  const result = await handleTranscribe(
    { path: 'journal/attachments/a.webm' },
    context({ isConfigured: false, refusal: '2 个插件都能转写（「甲」、「乙」），所以这次没有替你挑一个。' }),
  );

  assert.equal(result.status, 503);
  assert.match(JSON.stringify(result.body), /2 个插件都能转写/u);
  assert.doesNotMatch(JSON.stringify(result.body), /设置 ▸ 转写里填/u);
});

test('treats an empty transcript as a failure to transcribe', async () => {
  const result = await handleTranscribe(
    { path: 'journal/attachments/a.webm' },
    context({ transcribe: async () => '' }),
  );

  assert.equal(result.status, 502);
});
