/**
 * Serves the built web application from the same origin as the agent bridge.
 *
 * The desktop shell (`apps/desktop`) opens a window at this server rather than
 * loading `index.html` from disk, for two reasons that both come down to the
 * browser's rules:
 *
 * 1. The File System Access API needs a secure context, and a loopback origin
 *    is one.
 * 2. The renderer talks to `/agents` on its own origin, exactly as it does
 *    behind the Vite proxy in development, so no application code has to know
 *    whether it is running in a browser or in the shell.
 *
 * Nothing here is desktop-specific: a browser pointed at this port gets the
 * same app.
 */

import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';

/** The document every client route falls back to. */
export const SPA_FALLBACK = 'index.html';

/** Content types for the assets a Vite build produces. */
const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/** A file that exists inside the web root. */
export interface StaticFile {
  /** Absolute path of the file that would be read. */
  readonly path: string;
  /** Content type to answer with. */
  readonly contentType: string;
}

/**
 * Resolves a request path to a file inside the web root.
 *
 * This is the only place a URL becomes a path, so it is the only place that can
 * escape one. A request is refused unless the resolved path is still inside the
 * root, which makes `..`, encoded separators and absolute paths harmless rather
 * than a matter of remembering to filter them.
 *
 * @param urlPath - Path portion of the request URL, still percent-encoded.
 * @param root - Absolute path of the built web app.
 * @returns The file to serve, or `null` when the request cannot be satisfied.
 */
export const resolveStaticFile = (urlPath: string, root: string): StaticFile | null => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    // A malformed escape sequence is a malformed request, not a crash.
    return null;
  }

  if (decoded.includes('\0')) {
    return null;
  }

  /*
   * Refuse rather than reinterpret. `normalize` would fold `..` away and land
   * somewhere inside the root, which is safe but silent; a request that asks to
   * leave is a request to answer with 404, and saying so keeps the rule
   * readable.
   */
  if (decoded.split(/[/\\]+/).includes('..')) {
    return null;
  }

  const rootPath = resolve(root);
  const relative = normalize(decoded).replace(/^([/\\])+/, '');
  const candidate = resolve(join(rootPath, relative));

  if (candidate !== rootPath && !candidate.startsWith(rootPath + sep)) {
    return null;
  }

  const target = candidate === rootPath ? join(rootPath, SPA_FALLBACK) : candidate;
  return { path: target, contentType: contentTypeFor(target) };
};

/**
 * Answers the content type for a file name.
 * @param path - File path or name.
 * @returns The content type, defaulting to bytes when the extension is unknown.
 */
export const contentTypeFor = (path: string): string =>
  CONTENT_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';

/**
 * Reads a file from the web root.
 *
 * A path without an extension is a client route — `/notes/reading` — and falls
 * back to the single-page document. A missing file *with* an extension is a
 * genuinely missing asset, and is reported as such rather than answered with
 * HTML, because a 404 that looks like a page hides broken builds.
 *
 * @param urlPath - Path portion of the request URL.
 * @param root - Absolute path of the built web app.
 * @returns The file contents and type, or `null` when there is nothing to send.
 */
export const readStaticFile = async (
  urlPath: string,
  root: string,
): Promise<{ readonly body: Buffer; readonly contentType: string } | null> => {
  const file = resolveStaticFile(urlPath, root);
  if (file === null) {
    return null;
  }

  const loaded = await readFile(file.path).catch(() => null);
  if (loaded !== null) {
    return { body: loaded, contentType: file.contentType };
  }

  if (extname(file.path) !== '') {
    return null;
  }

  const fallback = resolve(join(resolve(root), SPA_FALLBACK));
  const document = await readFile(fallback).catch(() => null);
  return document === null ? null : { body: document, contentType: contentTypeFor(fallback) };
};
