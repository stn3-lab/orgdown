import { mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureIntoWorkspace } from '../capture/journal-capture.ts';
import { readWorkspaceDocuments, searchWorkspace } from './read-workspace.ts';

/**
 * Builds an empty workspace directory.
 * @param t - Test context, used to clean up afterwards.
 * @returns The workspace path.
 */
const workspaceNow = (t: { after: (fn: () => void) => void }): string => {
  const directory = mkdtempSync(join(tmpdir(), 'orgdown-search-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
};

/** Writes a note into the workspace. */
const writeNote = (workspace: string, slug: string, body: string): void => {
  mkdirSync(join(workspace, 'notes'), { recursive: true });
  writeFileSync(join(workspace, 'notes', `${slug}.org`), body, 'utf8');
};

const SEPTEMBER = '2026-09-07T01:15:00.000Z';

test('a document carries the time its own file was written', async (t) => {
  const workspace = workspaceNow(t);
  writeNote(workspace, '间隔重复', '#+TITLE: 间隔重复\n\n忘记不是失败\n');

  const documents = await readWorkspaceDocuments(workspace);
  const note = documents.find((document) => document.kind === 'note');

  /*
   * A reader outside the application has no clock of its own to offer: what it
   * can honestly say about when something changed is the file's own time, which
   * is what a published feed's `LAST-MODIFIED` and `DTSTAMP` are made of.
   */
  const written = statSync(join(workspace, 'notes', '间隔重复.org')).mtime;
  assert.equal(note?.modifiedAt?.getTime(), written.getTime());
});

test('finds a captured entry by its words', async (t) => {
  const workspace = workspaceNow(t);
  await captureIntoWorkspace({
    workspace,
    text: '读到一个关于间隔重复的观点',
    now: SEPTEMBER,
  });

  const matches = await searchWorkspace({ workspace, query: '间隔重复' });

  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.kind, 'journal');
  assert.equal(matches[0]?.day, '2026-09-07');
  assert.match(matches[0]?.title ?? '', /间隔重复/);
  assert.match(matches[0]?.id ?? '', /^journal:/);
});

test('finds a note, and says which kind it is', async (t) => {
  const workspace = workspaceNow(t);
  writeNote(workspace, '间隔重复', '#+TITLE: 间隔重复\n\n忘记不是失败\n');

  const matches = await searchWorkspace({ workspace, query: '忘记' });

  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.kind, 'note');
  assert.equal(matches[0]?.refId, '间隔重复');
  assert.equal(matches[0]?.day, '');
});

test('answers the filters the application answers', async (t) => {
  const workspace = workspaceNow(t);
  await captureIntoWorkspace({
    workspace,
    text: '周报重点 #work\n- [ ] 写总结',
    now: SEPTEMBER,
  });
  writeNote(workspace, '家务', '#+TITLE: 家务\n\n买洗衣液 #家事\n');

  const work = await searchWorkspace({ workspace, query: 'tag:work' });
  assert.equal(work.length, 1);
  assert.equal(work[0]?.kind, 'journal');

  const open = await searchWorkspace({ workspace, query: 'todo:open in:note' });
  assert.equal(open.length, 0);
});

test('reads the graph, so a dangling reference can be found', async (t) => {
  const workspace = workspaceNow(t);
  writeNote(workspace, 'linking', '#+TITLE: 连接\n\n见 [[orgdown://note/gone]]\n');

  const dangling = await searchWorkspace({ workspace, query: 'has:dangling' });

  assert.equal(dangling.length, 1);
  assert.equal(dangling[0]?.refId, 'linking');
});

test('reads a link an Emacs vault wrote as a name', async (t) => {
  /*
   * `ADR-0151`: `[[间隔重复]]` is a link to a note of that name, and the API's
   * index has to see the same links the application's own graph does — a
   * question about backlinks must not depend on which door it came through.
   */
  const workspace = workspaceNow(t);
  writeNote(workspace, '间隔重复', '#+TITLE: 间隔重复\n\n忘记不是失败\n');
  writeNote(workspace, 'linking', '#+TITLE: 连接\n\n见 [[间隔重复]]\n');

  const backlinks = await searchWorkspace({ workspace, query: 'link:间隔重复' });

  assert.deepEqual(
    backlinks.map((match) => match.refId),
    ['linking'],
  );
});

test('leaves a name to the block of the document that took it', async (t) => {
  // `ADR-0018`: the document's own `#+NAME:` owns the name, so this is not a
  // backlink from a note called that.
  const workspace = workspaceNow(t);
  writeNote(workspace, '间隔重复', '#+TITLE: 间隔重复\n\n忘记不是失败\n');
  writeNote(workspace, 'table', '#+TITLE: 表\n\n#+NAME: 间隔重复\n| a |\n\n见 [[间隔重复]]\n');

  assert.deepEqual(await searchWorkspace({ workspace, query: 'link:间隔重复' }), []);
});

test('reads a link written as a title, whatever the file is called', async (t) => {
  /*
   * `F-OE-009` AC-OE-009.1 (`ADR-0153`): the API's index has to resolve a name
   * the same way the application does — a vault written elsewhere links by title,
   * and its files are named after whatever the author called them.
   */
  const workspace = workspaceNow(t);
  writeNote(workspace, 'notes-about-reading', '#+TITLE: Reading notes\n\nbody\n');
  writeNote(workspace, 'linking', '#+TITLE: 连接\n\n见 [[Reading notes]]\n');

  const backlinks = await searchWorkspace({ workspace, query: 'link:notes-about-reading' });

  assert.deepEqual(
    backlinks.map((match) => match.refId),
    ['linking'],
  );
});

test('reads properties out of the drawer', async (t) => {
  const workspace = workspaceNow(t);
  await captureIntoWorkspace({
    workspace,
    text: '从浏览器记下的一句',
    now: SEPTEMBER,
    context: { capturedApp: 'com.apple.Safari' },
  });

  const matches = await searchWorkspace({ workspace, query: 'prop:CAPTURED_APP=safari' });

  assert.equal(matches.length, 1);
});

test('answers with nothing for an empty workspace', async (t) => {
  const workspace = workspaceNow(t);

  await assert.doesNotReject(searchWorkspace({ workspace, query: 'anything' }));
  assert.deepEqual(await searchWorkspace({ workspace, query: 'anything' }), []);
});

test('stops at the limit it was given', async (t) => {
  const workspace = workspaceNow(t);
  await captureIntoWorkspace({ workspace, text: '第一条 燕麦奶', now: SEPTEMBER });
  await captureIntoWorkspace({ workspace, text: '第二条 燕麦奶', now: SEPTEMBER });

  const matches = await searchWorkspace({ workspace, query: '燕麦奶', limit: 1 });

  assert.equal(matches.length, 1);
});
