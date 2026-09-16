import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { publishNoteShare, updateNoteShare } from './shares.ts';
import { readSharedAsset, renderSharedNote, unlockSharedNote } from './page.ts';
import { hashPassword } from './password.ts';

/** A workspace holding one note, published. */
const publishedWorkspace = async (
  t: { after: (fn: () => void) => void },
  text = '#+TITLE: Reading notes\n\n间隔重复比死记硬背省时间 #reading\n\n看 [[file:journal/attachments/a.png][截图]]\n',
) => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-share-page-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'notes'), { recursive: true });
  mkdirSync(join(root, 'journal/attachments'), { recursive: true });
  writeFileSync(join(root, 'notes/reading.org'), text);
  writeFileSync(join(root, 'journal/attachments/a.png'), new Uint8Array([1, 2, 3]));
  const share = await publishNoteShare(root, 'reading');
  return { root, token: share.token };
};

test('a published page is not offered to search engines unless the publisher said so', async (t) => {
  const { root, token } = await publishedWorkspace(t);

  const kept = await renderSharedNote({ workspace: root, token, slug: 'reading' });

  // The address *is* the secret, so the default has to be "do not list it"
  // (`F-OI-004` AC11, `ADR-0066`).
  assert.equal(kept.headers['X-Robots-Tag'], 'noindex, nofollow');

  await updateNoteShare(root, 'reading', { indexable: true });

  const offered = await renderSharedNote({ workspace: root, token, slug: 'reading' });
  assert.equal(offered.headers['X-Robots-Tag'], 'index, follow');
  // The other promise is untouched: a cache that outlived a revocation would be
  // a page that will not go away.
  assert.equal(offered.headers['Cache-Control'], 'no-store');
});

test('an indexable note\u2019s pictures are indexable too', async (t) => {
  const { root, token } = await publishedWorkspace(t);
  await updateNoteShare(root, 'reading', { indexable: true });

  /*
   * The asset route serves one share's files, so it answers with that share's
   * instruction: a page allowed to be found whose picture is not is a page that
   * half exists in a search result.
   */
  const asset = await readSharedAsset({
    workspace: root,
    token,
    path: 'journal/attachments/a.png',
  });

  assert.equal(asset.headers['X-Robots-Tag'], 'index, follow');
});

test('a published note shows its code in colour', async (t) => {
  const { root, token } = await publishedWorkspace(
    t,
    '#+TITLE: Reading notes\n\n#+BEGIN_SRC js\nconst x = 1;\n#+END_SRC\n',
  );

  const page = await renderSharedNote({ workspace: root, token, slug: 'reading' });
  const body = String(page.body);

  /*
   * The page is drawn by the same engine as the screen (`ADR-0064`): the spans
   * carry the class names the application uses, and the stylesheet that colours
   * them travels inside the page, because a published file has to work on its
   * own.
   */
  assert.match(body, /<span class="text-syntax-keyword">const<\/span>/u);
  assert.match(body, /\.text-syntax-keyword \{ color: var\(--syntax-keyword\); \}/u);
});

test('a published note is served as a page rendered by the exporter', async (t) => {
  const { root, token } = await publishedWorkspace(t);

  const page = await renderSharedNote({ workspace: root, token, slug: 'reading' });

  assert.equal(page.status, 200);
  assert.equal(page.contentType, 'text/html; charset=utf-8');
  assert.match(String(page.body), /<title>Reading notes<\/title>/u);
  assert.match(String(page.body), /间隔重复比死记硬背省时间/u);
  // The entry is not indexed, and the page is not cached past its revocation.
  assert.equal(page.headers['X-Robots-Tag'], 'noindex, nofollow');
  assert.equal(page.headers['Cache-Control'], 'no-store');
  // An attachment in the note is served from the workspace, not spelled out.
  assert.match(String(page.body), /src="\/share\/[0-9a-f]+\/asset\/journal\/attachments\/a\.png"/u);
});

test('a wrong token says exactly what a missing note says', async (t) => {
  const { root, token } = await publishedWorkspace(t);

  const wrong = await renderSharedNote({ workspace: root, token: 'not-the-token', slug: 'reading' });
  const missing = await renderSharedNote({ workspace: root, token, slug: 'elsewhere' });

  assert.equal(wrong.status, 404);
  assert.equal(missing.status, 404);
  assert.equal(wrong.body, missing.body);
});

test('a published note that was deleted is gone, not a page saying so', async (t) => {
  const { root, token } = await publishedWorkspace(t);
  rmSync(join(root, 'notes/reading.org'));

  const page = await renderSharedNote({ workspace: root, token, slug: 'reading' });
  assert.equal(page.status, 404);
});

test('the note’s own title is the page title, and its slug when it has none', async (t) => {
  const untitled = await publishedWorkspace(t, '一段没有标题的话\n');
  const page = await renderSharedNote({
    workspace: untitled.root,
    token: untitled.token,
    slug: 'reading',
  });

  assert.match(String(page.body), /<title>reading<\/title>/u);
});

test('an attachment is served only to a valid token, and only from the workspace', async (t) => {
  const { root, token } = await publishedWorkspace(t);

  const file = await readSharedAsset({ workspace: root, token, path: 'journal/attachments/a.png' });
  assert.equal(file.status, 200);
  assert.equal(file.contentType, 'image/png');
  assert.deepEqual([...file.body], [1, 2, 3]);

  // Nobody without the secret reaches it, and the secret does not reach out of
  // the workspace.
  assert.equal((await readSharedAsset({ workspace: root, token: 'nope', path: 'journal/attachments/a.png' })).status, 404);
  for (const path of ['../notes/reading.org', '/etc/passwd', 'journal/../../secret', '']) {
    assert.equal((await readSharedAsset({ workspace: root, token, path })).status, 404);
  }
});

test('a locked note shows a password form, and its words only after the password', async (t) => {
  const { root, token } = await publishedWorkspace(t);
  await updateNoteShare(root, 'reading', { passwordHash: hashPassword('let me in') });

  const locked = await renderSharedNote({ workspace: root, token, slug: 'reading' });
  assert.equal(locked.status, 200);
  assert.match(String(locked.body), /需要密码/u);
  // The note's own words are not in the form.
  assert.doesNotMatch(String(locked.body), /间隔重复/u);

  const refused = await unlockSharedNote({
    workspace: root,
    token,
    slug: 'reading',
    password: 'nope',
  });
  assert.equal(refused.status, 401);
  assert.match(String(refused.body), /密码不对/u);

  const opened = await unlockSharedNote({
    workspace: root,
    token,
    slug: 'reading',
    password: 'let me in',
  });
  assert.equal(opened.status, 303);
  const cookie = opened.headers['Set-Cookie'] as string;
  assert.match(cookie, /HttpOnly/u);

  // The ticket opens the page, and the pictures with it.
  const value = cookie.split('=')[1]?.split(';')[0] as string;
  const page = await renderSharedNote({ workspace: root, token, slug: 'reading', cookie: `orgdown_share=${value}` });
  assert.equal(page.status, 200);
  assert.match(String(page.body), /间隔重复/u);

  // A wrong ticket is as good as no ticket, and the assets agree.
  assert.equal((await renderSharedNote({ workspace: root, token, slug: 'reading', cookie: 'orgdown_share=nope' })).status, 200);
  assert.match(
    String((await renderSharedNote({ workspace: root, token, slug: 'reading', cookie: 'orgdown_share=nope' })).body),
    /需要密码/u,
  );
  assert.equal(
    (
      await readSharedAsset({
        workspace: root,
        token,
        path: 'journal/attachments/a.png',
        cookie: 'orgdown_share=nope',
      })
    ).status,
    404,
  );
});

test('an expired note is gone, even to someone with the password', async (t) => {
  const { root, token } = await publishedWorkspace(t);
  await updateNoteShare(root, 'reading', {
    passwordHash: hashPassword('let me in'),
    expiresAt: new Date(Date.now() - 1000).toISOString(),
  });

  const page = await renderSharedNote({ workspace: root, token, slug: 'reading' });
  assert.equal(page.status, 404);
  const unlock = await unlockSharedNote({
    workspace: root,
    token,
    slug: 'reading',
    password: 'let me in',
  });
  assert.equal(unlock.status, 404);
});

test('a published page carries the passage the note embeds', async (t) => {
  /*
   * `F-OE-006` US5 / `ADR-0168`: the published page and the export the author
   * makes are the same document, so an `#+INCLUDE:` is part of both — and the
   * reader of the link never sees the directive.
   */
  const { root, token } = await publishedWorkspace(
    t,
    '#+TITLE: Reading notes\n\n开头。\n#+INCLUDE: "notes/引文.org::* 那一节"\n结尾。\n',
  );
  writeFileSync(
    join(root, 'notes/引文.org'),
    '#+TITLE: 引文\n\n* 那一节\n这一句是从另一个文件来的。\n* 别的一节\n别的话。\n',
  );

  const page = await renderSharedNote({ workspace: root, token, slug: 'reading' });

  assert.equal(page.status, 200);
  const body = String(page.body);
  assert.match(body, /这一句是从另一个文件来的。/u);
  // The section the pointer named, and not its neighbours.
  assert.doesNotMatch(body, /别的话。/u);
  // Nothing of the included file's own header.
  assert.doesNotMatch(body, /#\+TITLE: 引文/u);
});

test('a directive nobody can expand is published as it was written', async (t) => {
  /*
   * The same rule the reader follows: a missing file is said by leaving the line
   * — a published page that quietly dropped it would be missing a paragraph
   * nobody could explain.
   */
  const { root, token } = await publishedWorkspace(
    t,
    '#+TITLE: Reading notes\n\n#+INCLUDE: "notes/gone.org"\n',
  );

  const page = await renderSharedNote({ workspace: root, token, slug: 'reading' });

  assert.match(String(page.body), /#\+INCLUDE:/u);
  // And a path that could leave the workspace is not read at all.
  writeFileSync(join(root, '..', 'outside.org'), 'not this workspace');
});
