import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureIntoWorkspace } from './journal-capture.ts';

/**
 * Builds an empty workspace directory.
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspaceNow = (t: { after: (fn: () => void) => void }): string => {
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-capture-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
};

/** Reads a workspace-relative file. */
const readWorkspaceFile = (workspace: string, path: string): string =>
  readFileSync(join(workspace, path), 'utf8');

const SEPTEMBER = '2026-09-07T01:15:00.000Z';

test('writes a capture into the bucket its timestamp belongs to', async (t) => {
  const workspace = workspaceNow(t);

  const outcome = await captureIntoWorkspace({
    workspace,
    text: '读到一个关于间隔重复的观点',
    now: SEPTEMBER,
  });

  assert.equal(outcome.bucket, 'journal/2026/2026-09-07.org');
  const text = readWorkspaceFile(workspace, outcome.bucket);
  assert.match(text, /#\+TITLE: 2026-09-07/);
  assert.match(text, /读到一个关于间隔重复的观点/);
  assert.match(text, new RegExp(`:ID: ${outcome.id}`));
});

test('records the context that was handed over', async (t) => {
  const workspace = workspaceNow(t);

  await captureIntoWorkspace({
    workspace,
    text: '想法',
    now: SEPTEMBER,
    context: {
      sourceUrl: 'https://example.test/a',
      capturedFrom: 'orgdown://journal/8a1b',
      capturedApp: 'com.apple.Safari',
      capturedWindow: '一篇论文 - 搜索',
    },
  });

  const text = readWorkspaceFile(workspace, 'journal/2026/2026-09-07.org');
  assert.match(text, /:SOURCE_URL: https:\/\/example\.test\/a/);
  assert.match(text, /:CAPTURED_FROM: orgdown:\/\/journal\/8a1b/);
  assert.match(text, /:CAPTURED_APP: com\.apple\.Safari/);
  assert.match(text, /:CAPTURED_WINDOW: 一篇论文 - 搜索/);
});

test('records nothing it was not told', async (t) => {
  const workspace = workspaceNow(t);

  await captureIntoWorkspace({ workspace, text: '凭空想到的', now: SEPTEMBER });

  const text = readWorkspaceFile(workspace, 'journal/2026/2026-09-07.org');
  for (const property of ['SOURCE_URL', 'CAPTURED_FROM', 'CAPTURED_APP', 'CAPTURED_WINDOW']) {
    assert.equal(text.includes(property), false, `${property} should not be written`);
  }
});

test('flattens and caps a window title rather than copying a document in', async (t) => {
  const workspace = workspaceNow(t);

  await captureIntoWorkspace({
    workspace,
    text: '想法',
    now: SEPTEMBER,
    context: { capturedWindow: `第一行\n${'x'.repeat(400)}` },
  });

  const line = readWorkspaceFile(workspace, 'journal/2026/2026-09-07.org')
    .split('\n')
    .find((candidate) => candidate.includes('CAPTURED_WINDOW'));

  // One line, 120 characters of title, and the drawer's shape intact.
  assert.equal(line?.trimEnd().endsWith('…'), true);
  assert.equal(line?.trim().length, ':CAPTURED_WINDOW: '.length + 120);
});

test('follows the workspace configuration for where a period starts', async (t) => {
  const workspace = workspaceNow(t);
  mkdirSync(join(workspace, '.orgdown'), { recursive: true });
  writeFileSync(join(workspace, '.orgdown', 'config.json'), '{"journalGranularity":"monthly"}');

  const outcome = await captureIntoWorkspace({ workspace, text: '月度文件', now: SEPTEMBER });

  assert.equal(outcome.bucket, 'journal/2026/2026-09-01.org');
});

test('uses the default period when the configuration is unusable', async (t) => {
  const workspace = workspaceNow(t);
  mkdirSync(join(workspace, '.orgdown'), { recursive: true });
  writeFileSync(join(workspace, '.orgdown', 'config.json'), '{ not json');

  const outcome = await captureIntoWorkspace({ workspace, text: '配置坏了也要落盘', now: SEPTEMBER });

  assert.equal(outcome.bucket, 'journal/2026/2026-09-07.org');
});

test('appends without disturbing what is already there', async (t) => {
  const workspace = workspaceNow(t);

  await captureIntoWorkspace({ workspace, text: '第一条', now: SEPTEMBER });
  await captureIntoWorkspace({
    workspace,
    text: '第二条',
    now: '2026-09-07T02:30:00.000Z',
  });

  const text = readWorkspaceFile(workspace, 'journal/2026/2026-09-07.org');
  assert.match(text, /第一条/);
  assert.match(text, /第二条/);
  // Newest first, the way the file reads top to bottom.
  assert.ok(text.indexOf('第二条') < text.indexOf('第一条'));
  assert.equal(text.match(/#\+TITLE:/g)?.length, 1);
});

test('does not lose a capture when two arrive together', async (t) => {
  const workspace = workspaceNow(t);

  /*
   * Writing an entry is read-modify-write on one file, so two clients posting
   * at once is the case that loses text if the bridge does not serialise them.
   */
  await Promise.all([
    captureIntoWorkspace({ workspace, text: '同时一', now: SEPTEMBER }),
    captureIntoWorkspace({ workspace, text: '同时二', now: '2026-09-07T03:00:00.000Z' }),
  ]);

  const text = readWorkspaceFile(workspace, 'journal/2026/2026-09-07.org');
  assert.match(text, /同时一/);
  assert.match(text, /同时二/);
});

test('refuses text that is empty once trimmed', async (t) => {
  const workspace = workspaceNow(t);

  await assert.rejects(
    () => captureIntoWorkspace({ workspace, text: '   \n ', now: SEPTEMBER }),
    /empty/i,
  );
});
