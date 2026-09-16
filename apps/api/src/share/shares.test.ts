import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  publishNoteShare,
  shareForToken,
  updateNoteShare,
  readShares,
  revokeNoteShare,
  shareSlugForToken,
  SHARES_FILE,
  writeShares,
} from './shares.ts';

/**
 * Builds an empty workspace.
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspaceNow = (t: { after: (fn: () => void) => void }): string => {
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-shares-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
};

test('a note keeps its address when it is published again', async (t) => {
  const root = workspaceNow(t);

  const first = await publishNoteShare(root, 'reading', () => new Date('2026-09-15T10:00:00Z'));
  const again = await publishNoteShare(root, 'reading', () => new Date('2026-09-16T10:00:00Z'));

  // A link somebody has already sent must not stop working because the note was
  // shared a second time.
  assert.equal(again.token, first.token);
  assert.equal(again.createdAt, '2026-09-15T10:00:00.000Z');
  assert.deepEqual(await readShares(root), [first]);
});

test('the file is written for its owner only, because it holds secrets', async (t) => {
  const root = workspaceNow(t);
  await publishNoteShare(root, 'reading');

  assert.equal(statSync(join(root, SHARES_FILE)).mode & 0o777, 0o600);
  assert.match(readFileSync(join(root, SHARES_FILE), 'utf8'), /"version": 1/u);
});

test('a token reaches its own note and no other', async (t) => {
  const root = workspaceNow(t);
  const share = await publishNoteShare(root, 'reading');
  await publishNoteShare(root, 'archive');

  assert.equal(await shareSlugForToken(root, share.token), 'reading');
  assert.equal(await shareSlugForToken(root, 'not-a-token'), null);
  // A workspace that is not there publishes nothing, so no token reaches it.
  assert.equal(await shareSlugForToken(null, share.token), null);
});

test('taking one note back leaves the others alone', async (t) => {
  const root = workspaceNow(t);
  const reading = await publishNoteShare(root, 'reading');
  const archive = await publishNoteShare(root, 'archive');

  await revokeNoteShare(root, 'reading');

  assert.equal(await shareSlugForToken(root, reading.token), null);
  assert.equal(await shareSlugForToken(root, archive.token), 'archive');
});

test('a broken file reads as nothing published', async (t) => {
  const root = workspaceNow(t);
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  writeFileSync(join(root, SHARES_FILE), '{ not json');
  assert.deepEqual(await readShares(root), []);

  await writeShares(root, [
    { slug: 'reading', token: 'tok', createdAt: 'x', expiresAt: null, passwordHash: null, indexable: false },
  ]);
  writeFileSync(
    join(root, SHARES_FILE),
    JSON.stringify({ version: 1, shares: [{ slug: 'reading' }, { slug: '' }, 'nope'] }),
  );
  // An entry with no token is not a publication, and a settings file somebody
  // edited must never be read as "published".
  assert.deepEqual(await readShares(root), []);
});

test('a page is not offered to search engines until the publisher says so', async (t) => {
  const root = workspaceNow(t);
  await publishNoteShare(root, 'reading');

  // Default off: the address is the secret (`F-OI-004` AC11, `ADR-0066`).
  const [created] = await readShares(root);
  assert.equal(created?.indexable, false);

  const updated = await updateNoteShare(root, 'reading', { indexable: true });
  assert.equal(updated?.indexable, true);
  assert.equal((await readShares(root))[0]?.indexable, true);

  // A file written before this field existed is a page nobody offered to index.
  await writeShares(root, [
    { slug: 'reading', token: 'tok', createdAt: 'x', expiresAt: null, passwordHash: null, indexable: false },
  ]);
  const { readFile, writeFile } = await import('node:fs/promises');
  const raw = JSON.parse(await readFile(join(root, SHARES_FILE), 'utf8')) as {
    shares: Record<string, unknown>[];
  };
  delete raw.shares[0]?.indexable;
  await writeFile(join(root, SHARES_FILE), JSON.stringify(raw));
  assert.equal((await readShares(root))[0]?.indexable, false);
});

test('a deadline closes the link without anybody having to run anything', async (t) => {
  const root = workspaceNow(t);
  const share = await publishNoteShare(root, 'reading');

  // Published for as long as the user leaves it published.
  assert.equal(share.expiresAt, null);
  assert.equal(await shareSlugForToken(root, share.token), 'reading');

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await updateNoteShare(root, 'reading', { expiresAt: tomorrow });
  assert.equal(await shareSlugForToken(root, share.token), 'reading');

  // A deadline in the past reads exactly like a link that never existed — and
  // the record is still there, so the dialog can say what happened.
  const yesterday = new Date(Date.now() - 60 * 1000).toISOString();
  await updateNoteShare(root, 'reading', { expiresAt: yesterday });
  assert.equal(await shareSlugForToken(root, share.token), null);
  assert.equal((await shareForToken(root, share.token))?.slug, 'reading');

  // Taken off: the link works again, with the same address.
  await updateNoteShare(root, 'reading', { expiresAt: null });
  assert.equal(await shareSlugForToken(root, share.token), 'reading');
});

test('changing what a share promises keeps its address', async (t) => {
  const root = workspaceNow(t);
  const share = await publishNoteShare(root, 'reading');

  const changed = await updateNoteShare(root, 'reading', { passwordHash: 'salt:digest' });
  assert.equal(changed?.token, share.token);
  assert.equal(changed?.passwordHash, 'salt:digest');
  // A note that was never published has nothing to change.
  assert.equal(await updateNoteShare(root, 'elsewhere', { passwordHash: 'x' }), null);
});
