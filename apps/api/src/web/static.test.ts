import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentTypeFor, readStaticFile, resolveStaticFile } from './static.ts';

/**
 * Builds a web root with the files a Vite build would produce.
 * @returns The absolute path of the temporary web root.
 */
const buildWebRoot = (): string => {
  const root = mkdtempSync(join(tmpdir(), 'orgdown-web-'));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'index.html'), '<!doctype html><div id="root"></div>');
  writeFileSync(join(root, 'assets', 'index-abc123.js'), 'console.log("app");');
  writeFileSync(join(root, 'assets', 'index-abc123.css'), '.a{color:red}');
  return root;
};

test('serves the document for the root path', async () => {
  const root = buildWebRoot();
  const file = await readStaticFile('/', root);

  assert.equal(file?.contentType, 'text/html; charset=utf-8');
  assert.match(String(file?.body), /id="root"/);
});

test('serves an asset with its own content type', async () => {
  const root = buildWebRoot();

  const script = await readStaticFile('/assets/index-abc123.js', root);
  const styles = await readStaticFile('/assets/index-abc123.css', root);

  assert.equal(script?.contentType, 'text/javascript; charset=utf-8');
  assert.equal(styles?.contentType, 'text/css; charset=utf-8');
});

test('answers a client route with the document', async () => {
  const root = buildWebRoot();

  // `/notes/reading` is a route, not a file: the app resolves it.
  const file = await readStaticFile('/notes/reading', root);

  assert.equal(file?.contentType, 'text/html; charset=utf-8');
});

test('reports a missing asset as missing, not as a page', async () => {
  const root = buildWebRoot();

  // A 404 answered with HTML hides a broken build behind a working-looking page.
  assert.equal(await readStaticFile('/assets/missing-xyz.js', root), null);
});

test('refuses to leave the web root', async () => {
  const root = buildWebRoot();

  /*
   * The whole point of resolving here: a request is a path, and a path is how a
   * file server is made to read something else. Every spelling of "go up" has
   * to fail, including the percent-encoded one.
   */
  assert.equal(resolveStaticFile('/../../etc/passwd', root), null);
  assert.equal(resolveStaticFile('/..%2f..%2fetc%2fpasswd', root), null);
  assert.equal(resolveStaticFile('/%2e%2e/%2e%2e/etc/passwd', root), null);
  assert.equal(await readStaticFile('/../../etc/passwd', root), null);
});

test('refuses a malformed escape and a null byte', () => {
  const root = buildWebRoot();

  assert.equal(resolveStaticFile('/%E0%A4%A', root), null);
  assert.equal(resolveStaticFile('/index.html%00.png', root), null);
});

test('names the content type of the files a build contains', () => {
  assert.equal(contentTypeFor('a/b/c.js'), 'text/javascript; charset=utf-8');
  assert.equal(contentTypeFor('logo.SVG'), 'image/svg+xml');
  assert.equal(contentTypeFor('font.woff2'), 'font/woff2');
  assert.equal(contentTypeFor('mystery.bin'), 'application/octet-stream');
});
