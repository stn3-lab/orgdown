import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  CALENDAR_SETTINGS_FILE,
  generatePublishToken,
  publishTokenSource,
  readPublishToken,
  resolvePublishToken,
  writePublishToken,
} from './publish-file.ts';

/**
 * Builds an empty workspace.
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspaceNow = (t: { after: (fn: () => void) => void }): string => {
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-publish-file-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
};

test('a workspace that has never published is off', async (t) => {
  const workspace = workspaceNow(t);

  assert.equal(await readPublishToken(workspace), null);
  assert.equal(await publishTokenSource(workspace, null), 'off');
  // No workspace at all is also off, not an error: the service may be running
  // before anybody has told it where the workspace is.
  assert.equal(await readPublishToken(null), null);
});

test('a token written is a token read back, readable only by its owner', async (t) => {
  const workspace = workspaceNow(t);
  await writePublishToken(workspace, 'k7Qp2');

  assert.equal(await readPublishToken(workspace), 'k7Qp2');
  assert.equal(await publishTokenSource(workspace, null), 'workspace');

  // The token is the secret, so the file must not be world-readable.
  const mode = statSync(join(workspace, CALENDAR_SETTINGS_FILE)).mode & 0o777;
  assert.equal(mode, 0o600);
});

test('turning it off takes the token away rather than hiding it', async (t) => {
  const workspace = workspaceNow(t);
  await writePublishToken(workspace, 'k7Qp2');
  await writePublishToken(workspace, null);

  assert.equal(await readPublishToken(workspace), null);
});

test('a file somebody edited by hand is off, not a crash', async (t) => {
  const workspace = workspaceNow(t);
  mkdirSync(join(workspace, '.orgdown'), { recursive: true });

  writeFileSync(join(workspace, CALENDAR_SETTINGS_FILE), 'not json at all', 'utf8');
  assert.equal(await readPublishToken(workspace), null);

  writeFileSync(join(workspace, CALENDAR_SETTINGS_FILE), '{"version":1,"token":"  "}', 'utf8');
  assert.equal(await readPublishToken(workspace), null);

  writeFileSync(join(workspace, CALENDAR_SETTINGS_FILE), '{"version":1,"token":7}', 'utf8');
  assert.equal(await readPublishToken(workspace), null);
});

test('the environment overrides the workspace, and says so', async (t) => {
  const workspace = workspaceNow(t);
  await writePublishToken(workspace, 'from-the-file');

  // A service somebody started by hand with a token keeps answering that token:
  // a feed that ignored its operator would be serving an address nobody chose.
  assert.equal(await resolvePublishToken(workspace, 'from-the-env'), 'from-the-env');
  assert.equal(await publishTokenSource(workspace, 'from-the-env'), 'env');
  assert.equal(await resolvePublishToken(workspace, null), 'from-the-file');
});

test('generates a different token every time, long enough to be a secret', () => {
  const first = generatePublishToken();
  const second = generatePublishToken();

  assert.notEqual(first, second);
  assert.match(first, /^[0-9a-f]{32}$/);
});
