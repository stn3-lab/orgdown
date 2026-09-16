/**
 * A published note, as a page somebody else can read (`F-OI-004`).
 *
 * Served by the same process that serves the workspace's other read-only views,
 * and rendered by the same exporter the application uses — so a shared page and
 * the export the user makes are the same document, not two renderings that drift
 * (`F-OI-001`).
 *
 * Two rules come from `ADR-0037`, because this is the same kind of thing as a
 * calendar feed: an address that is not the right one answers exactly what a
 * missing note answers, and nothing here writes.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { notePath, readDocumentProperties, resolveIncludes } from '@orgdown/orgdown-core';
import { prepareCodeLanguages, codeHtml } from '@orgdown/orgdown-code';
import { buildHtmlDocument, orgToHtml } from '@orgdown/orgdown-export';
import { isShareExpired, shareForToken } from './shares.ts';
import { isUnlocked, readCookie, unlockTicket, verifyPassword } from './password.ts';

/** What the server should answer with. */
export interface SharedPage {
  readonly status: number;
  readonly contentType: string;
  /** Response headers beyond the content type. */
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | Uint8Array;
}

/** Content types for the attachments a note can carry. */
const MEDIA_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
};

/** Cookie a browser keeps after unlocking a share. */
export const UNLOCK_COOKIE = 'orgdown_share';

/** How long an unlock lasts, in seconds. Twelve hours: a day of reading. */
const UNLOCK_MAX_AGE = 12 * 60 * 60;

/** What every answer here says about indexing and caching. */
const SHARED_HEADERS: Readonly<Record<string, string>> = {
  /*
   * A link that is not meant to be found must say so: the address *is* the
   * secret, and a page that turns up in a search result is a page whose secret
   * has been spent. Off is the default; a publisher who wants to be found says
   * so per share (`ADR-0066`), and the header is what carries that answer — a
   * crawler reads this, not our intentions.
   */
  'X-Robots-Tag': 'noindex, nofollow',
  /*
   * The page follows the workspace. `no-store` is not about the search engine:
   * a cache that outlived a revocation would be a page that will not go away.
   */
  'Cache-Control': 'no-store',
};

/**
 * The headers one published page is served with.
 *
 * @param indexable - Whether the publisher asked to be found.
 * @returns The headers, with the crawler instruction the share chose.
 */
const headersFor = (indexable: boolean): Readonly<Record<string, string>> =>
  indexable
    ? { ...SHARED_HEADERS, 'X-Robots-Tag': 'index, follow' }
    : SHARED_HEADERS;

/**
 * Whether a path stays inside the workspace.
 *
 * @param path - Path from the address.
 * @returns `true` when it may be read.
 */
const isWorkspacePath = (path: string): boolean =>
  path !== '' &&
  !path.startsWith('/') &&
  !path.includes('\\') &&
  !path.includes('\0') &&
  path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');

/** The note's own title, or its slug when it did not write one. */
const titleOf = (text: string, slug: string): string => {
  for (const [key, value] of readDocumentProperties(text)) {
    if (key.toUpperCase() === 'TITLE' && value.trim() !== '') {
      return value.trim();
    }
  }
  return slug;
};

/**
 * Renders one published note.
 *
 * @param request - The workspace, the token from the address, and the slug.
 * @returns The page, or a 404 that says nothing about which half was wrong.
 */
export const renderSharedNote = async ({
  workspace,
  token,
  slug,
  cookie,
  now = new Date(),
}: {
  readonly workspace: string | null;
  readonly token: string;
  readonly slug: string;
  /** The `Cookie` header, when the request carried one. */
  readonly cookie?: string | undefined;
  readonly now?: Date;
}): Promise<SharedPage> => {
  const missing: SharedPage = {
    status: 404,
    contentType: 'text/plain; charset=utf-8',
    headers: SHARED_HEADERS,
    body: '没有这一页。',
  };

  const share = await shareForToken(workspace, token);
  if (workspace === null || share === null || share.slug !== slug || isShareExpired(share, now)) {
    return missing;
  }

  /*
   * A password turns the address into half of the secret (`AC3`). What is shown
   * without it is a form, not a hint: the page's own content is never sent to
   * someone who has not typed it.
   */
  if (
    share.passwordHash !== null &&
    !isUnlocked(readCookie(cookie, UNLOCK_COOKIE), token, share.passwordHash)
  ) {
    return {
      status: 200,
      contentType: 'text/html; charset=utf-8',
      headers: SHARED_HEADERS,
      body: passwordForm({ token, slug, message: null }),
    };
  }

  let text: string;
  try {
    text = await readFile(join(workspace, notePath(slug)), 'utf8');
  } catch {
    // Published and deleted is the same answer as never published: a page that
    // exists saying "gone" is a page that exists.
    return { status: 404, contentType: 'text/plain; charset=utf-8', headers: SHARED_HEADERS, body: '没有这一页。' };
  }

  /*
   * `#+INCLUDE:` lines are expanded before anything is rendered (`F-OE-006`
   * US5, `ADR-0168`): the page a reader is sent and the export the author makes
   * are the same document, so a passage the note embeds is part of both. A
   * directive that cannot be expanded stays **as written** — a published page
   * that quietly dropped it would be missing a paragraph nobody could explain.
   */
  const resolved = await resolveIncludes(text, (path) =>
    readFile(join(workspace, path), 'utf8').then(
      (contents) => contents,
      () => null,
    ),
  );
  const published = resolved.text;

  const title = titleOf(published, slug);
  /*
   * Load the grammars this note's source blocks name *before* rendering
   * (`ADR-0064`): `orgToHtml` walks a document once and cannot wait for an
   * import in the middle of its walk, and a published page whose code is
   * coloured the way the author saw it is the point of publishing it.
   */
  await prepareCodeLanguages(published);
  const body = orgToHtml(published, {
    assetBase: `/share/${token}/asset`,
    highlight: codeHtml,
  });

  return {
    status: 200,
    contentType: 'text/html; charset=utf-8',
    // What the publisher asked about being found, per share (`ADR-0066`).
    headers: headersFor(share.indexable),
    body: buildHtmlDocument({ title, body }),
  };
};

/**
 * Serves one of the workspace's files to a published page.
 *
 * Only a valid share token may ask, and only a path that stays inside the
 * workspace can be read: a page that handed out `../` would be handing out the
 * machine (`F-OI-004` AC9).
 *
 * @param request - The workspace, the token, and the path from the address.
 * @returns The file, or a 404.
 */
export const readSharedAsset = async ({
  workspace,
  token,
  path,
  cookie,
  now = new Date(),
}: {
  readonly workspace: string | null;
  readonly token: string;
  readonly path: string;
  readonly cookie?: string | undefined;
  readonly now?: Date;
}): Promise<SharedPage> => {
  const missing: SharedPage = {
    status: 404,
    contentType: 'text/plain; charset=utf-8',
    headers: SHARED_HEADERS,
    body: '没有这个文件。',
  };

  if (workspace === null || !isWorkspacePath(path)) {
    return missing;
  }

  const share = await shareForToken(workspace, token);
  if (share === null || isShareExpired(share, now)) {
    return missing;
  }
  /*
   * A locked note's pictures are as private as its words: someone who has the
   * address but not the password gets the same answer here as for a file that is
   * not there.
   */
  if (
    share.passwordHash !== null &&
    !isUnlocked(readCookie(cookie, UNLOCK_COOKIE), token, share.passwordHash)
  ) {
    return missing;
  }

  let body: Uint8Array;
  try {
    body = await readFile(join(workspace, path));
  } catch {
    return missing;
  }

  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  return {
    status: 200,
    contentType: MEDIA_TYPES[extension] ?? 'application/octet-stream',
    headers: headersFor(share.indexable),
    body,
  };
};

/**
 * The page a locked note shows: one field, and nothing about the note.
 *
 * Self-contained on purpose — no stylesheet to fetch, no script to run — because
 * this page is served by a local service to whatever browser was sent the
 * address, and the only thing it has to do is take a password.
 *
 * @param request - The token, the slug, and what went wrong last time.
 * @returns The HTML.
 */
const passwordForm = ({
  token,
  slug,
  message,
}: {
  readonly token: string;
  readonly slug: string;
  readonly message: string | null;
}): string =>
  [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<title>需要密码</title>',
    '<style>',
    'body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;background:#111;color:#eee;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}',
    'form{background:#1c1c1e;padding:1.5rem;border-radius:12px;min-width:16rem}',
    'p{margin:0 0 .75rem;font-size:.9rem;color:#aaa}',
    'input{width:100%;box-sizing:border-box;padding:.5rem .6rem;border-radius:8px;border:1px solid #333;background:#111;color:#eee}',
    'button{margin-top:.75rem;width:100%;padding:.5rem;border-radius:8px;border:0;background:#4f46e5;color:#fff;font-weight:500}',
    '.error{color:#f87171}',
    '</style>',
    '</head>',
    '<body>',
    '<form method="post" action="/share/' + token + '/' + encodeURIComponent(slug) + '/unlock">',
    '<p>这篇笔记需要密码。</p>',
    message === null ? '' : `<p class="error">${escapeHtmlText(message)}</p>`,
    '<input type="password" name="password" autofocus autocomplete="current-password" aria-label="密码" />',
    '<button type="submit">打开</button>',
    '</form>',
    '</body>',
    '</html>',
  ].join('');

/** Escapes text for the one form we render. */
const escapeHtmlText = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Unlocks a published note (`AC3`).
 *
 * Nothing is stored: the browser is given an HMAC keyed by the password hash
 * (`password.ts`), so a restart does not log anyone out and nobody who merely has
 * the address can mint one.
 *
 * @param request - The workspace, the token, the slug, and what was typed.
 * @returns The page, a redirect with the ticket, or the form again.
 */
export const unlockSharedNote = async ({
  workspace,
  token,
  slug,
  password,
  now = new Date(),
}: {
  readonly workspace: string | null;
  readonly token: string;
  readonly slug: string;
  readonly password: string;
  readonly now?: Date;
}): Promise<SharedPage> => {
  const share = await shareForToken(workspace, token);
  if (workspace === null || share === null || share.slug !== slug || isShareExpired(share, now)) {
    return {
      status: 404,
      contentType: 'text/plain; charset=utf-8',
      headers: SHARED_HEADERS,
      body: '没有这一页。',
    };
  }

  if (share.passwordHash !== null && !verifyPassword(password, share.passwordHash)) {
    return {
      status: 401,
      contentType: 'text/html; charset=utf-8',
      headers: SHARED_HEADERS,
      body: passwordForm({ token, slug, message: '密码不对。' }),
    };
  }

  const ticket = share.passwordHash === null ? null : unlockTicket(token, share.passwordHash);
  return {
    status: 303,
    contentType: 'text/plain; charset=utf-8',
    headers: {
      ...SHARED_HEADERS,
      Location: `/share/${token}/${encodeURIComponent(slug)}`,
      ...(ticket === null
        ? {}
        : {
            'Set-Cookie': `${UNLOCK_COOKIE}=${ticket}; Path=/share/${token}/; HttpOnly; SameSite=Lax; Max-Age=${UNLOCK_MAX_AGE}`,
          }),
    },
    body: '',
  };
};
