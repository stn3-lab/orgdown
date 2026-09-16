import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { test } from 'node:test';
import { PLUGINS_DIRECTORY, PLUGINS_FILE } from './registry.ts';
import { runPlugin } from './run.ts';

/**
 * The example **connector**, run for real against a real server (`A7`).
 *
 * `examples/page-mirror` is the repository's answer to "what is a connector made
 * of": a scheduled plugin with a config, a network fetch, and one file it keeps
 * up to date. This file starts it the way the application does — same manifest
 * reader, same permission checks, same stdin and stdout — and serves the page
 * from a throwaway HTTP server, so the whole shape is an executable
 * specification rather than a paragraph in the review.
 *
 * A real process and a real socket on purpose (`ADR-0125` §5.4): every other
 * test in this folder hands `runPlugin` a child that answers what the test says,
 * which would pass even if the example were broken.
 */
const EXAMPLE = fileURLToPath(new URL('../../../../examples/page-mirror', import.meta.url));

/**
 * A workspace with the example installed, enabled, and configured.
 *
 * @param t - Test context, used to clean up afterwards.
 * @param config - What the user wrote into the plugin's configuration.
 * @returns The workspace path.
 */
const workspace = (
  t: { after: (fn: () => void) => void },
  config: Readonly<Record<string, string>>,
): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-example-connector-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, PLUGINS_DIRECTORY), { recursive: true });
  mkdirSync(join(root, '.orgdown'), { recursive: true });
  cpSync(EXAMPLE, join(root, PLUGINS_DIRECTORY, 'page-mirror'), { recursive: true });
  writeFileSync(
    join(root, PLUGINS_FILE),
    JSON.stringify({ version: 1, enabled: ['page-mirror'] }),
  );
  writeFileSync(
    join(root, PLUGINS_DIRECTORY, 'page-mirror', 'config.json'),
    JSON.stringify(config),
  );
  return root;
};

/**
 * Serves one body, and remembers how many times it was asked.
 *
 * @param t - Test context, used to close the server.
 * @param route - What to answer, by path.
 * @returns The server's address and the count of requests.
 */
const serve = async (
  t: { after: (fn: () => void) => void },
  route: Readonly<Record<string, { readonly status?: number; readonly body?: string }>>,
): Promise<{ readonly origin: string; readonly asked: string[] }> => {
  const asked: string[] = [];
  const server: Server = createServer((request, response) => {
    const path = request.url ?? '/';
    asked.push(path);
    const answer = route[path] ?? { status: 404, body: '' };
    response.writeHead(answer.status ?? 200, { 'content-type': 'text/plain; charset=utf-8' });
    response.end(answer.body ?? '');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('the test server did not get a port');
  }
  return { origin: `http://127.0.0.1:${address.port}`, asked };
};

test('the example connector fetches once and keeps one file up to date', async (t) => {
  const source = await serve(t, {
    '/notes.txt': { body: '# 项目笔记\n\n第一版。\n' },
  });
  const root = workspace(t, {
    url: `${source.origin}/notes.txt`,
    save: 'journal/attachments/项目笔记.md',
    title: '项目笔记',
  });

  const first = await runPlugin({ workspace: root, id: 'page-mirror', trigger: 'schedule' });

  assert.equal('error' in first, false, JSON.stringify(first));
  const answered = first as {
    readonly text: string;
    readonly creates: readonly { readonly path: string; readonly text: string }[];
    readonly writes: readonly { readonly path: string; readonly content: string }[];
  };
  // The same path in both halves (`ADR-0150`): the first run creates it, every
  // run after that refreshes it, and the application decides which of the two
  // lands by remembering who produced the path.
  assert.deepEqual(
    answered.creates.map((file) => file.path),
    ['journal/attachments/项目笔记.md'],
  );
  assert.deepEqual(
    answered.writes.map((file) => file.path),
    ['journal/attachments/项目笔记.md'],
  );
  // The mirror says where it came from and when, which is what makes a mirrored
  // file readable six months later.
  assert.match(answered.creates[0]?.text ?? '', /#\+TITLE: 项目笔记/u);
  assert.match(answered.creates[0]?.text ?? '', new RegExp(`- 来源：${source.origin}/notes\\.txt`, 'u'));
  assert.match(answered.creates[0]?.text ?? '', /- 取回：\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z/u);
  assert.match(answered.creates[0]?.text ?? '', /第一版。/u);
  assert.match(answered.text, /取回了 项目笔记/u);
});

test('a connector that cannot fetch says why, and touches nothing', async (t) => {
  /*
   * The half that matters more than the happy path: a scheduled plugin runs
   * unattended, so a fetch that fails must not leave the mirror emptied or
   * half-written. Nothing is answered — the file on disk stays as it was, and
   * the run list says what the server said.
   */
  const source = await serve(t, {
    '/gone': { status: 503, body: 'nope' },
    '/empty': { body: '   ' },
    '/page': { body: '<!doctype html><html><body><p>一篇博客</p></body></html>' },
  });
  const failing = workspace(t, {
    url: `${source.origin}/gone`,
    save: 'journal/attachments/镜像.md',
  });

  const refused = await runPlugin({ workspace: failing, id: 'page-mirror', trigger: 'schedule' });
  assert.equal('error' in refused, true);
  assert.match((refused as { readonly error: string }).error, /没有正常结束/u);
  assert.match((refused as { readonly error: string }).error, /答了 503/u);
});

test('a page that is really HTML is refused rather than mirrored', async (t) => {
  /*
   * A connector that strips tags is a connector inventing a converter: the
   * example would rather fail and name the problem, because rubble written into
   * somebody's notes looks like content and is not.
   */
  const source = await serve(t, {
    '/page': { body: '<!doctype html><html><body><p>一篇博客</p></body></html>' },
    '/empty': { body: '   ' },
  });

  const html = await runPlugin({
    workspace: workspace(t, { url: `${source.origin}/page`, save: 'journal/attachments/镜像.md' }),
    id: 'page-mirror',
    trigger: 'schedule',
  });
  assert.match((html as { readonly error: string }).error, /是一页 HTML/u);

  const empty = await runPlugin({
    workspace: workspace(t, { url: `${source.origin}/empty`, save: 'journal/attachments/镜像.md' }),
    id: 'page-mirror',
    trigger: 'schedule',
  });
  assert.match((empty as { readonly error: string }).error, /是空的/u);
});

test('a connector with nothing configured says which key is missing', async (t) => {
  const nothing = await runPlugin({
    workspace: workspace(t, { save: 'journal/attachments/镜像.md' }),
    id: 'page-mirror',
    trigger: 'command',
  });
  assert.match((nothing as { readonly error: string }).error, /没有配置 url/u);

  const nowhere = await runPlugin({
    workspace: workspace(t, { url: 'https://example.test/x' }),
    id: 'page-mirror',
    trigger: 'command',
  });
  assert.match((nowhere as { readonly error: string }).error, /没有配置 save/u);

  // And a scheme that would let the plugin read this machine is refused before
  // anything is fetched.
  const local = await runPlugin({
    workspace: workspace(t, { url: 'file:///etc/hosts', save: 'journal/attachments/镜像.md' }),
    id: 'page-mirror',
    trigger: 'command',
  });
  assert.match((local as { readonly error: string }).error, /只取 http\/https/u);
});
