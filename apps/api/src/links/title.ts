// Reading a page's title for a link card (`F-OE-006` AC3, `ADR-0217`, as
// corrected by this round).
//
// The one place this service reaches the network, and the rules are narrow:
//
// * **only the address the reader asked about**, parsed as `http:`/`https:` — a
//   `file:` URL would be this service reading the user's disk on the strength of
//   a link;
// * **a timeout and a size cap**, because a page that never answers or never
//   ends would hang a request somebody made from a note;
// * **one thing read**: the `<title>`. Not the description, not an image — each
//   would be another parse or another request;
// * **nothing written**: the answer is a title, and what to do with it is the
//   caller's decision.
//
// What asks for it is a person pressing something in their own note: that press
// is the consent (`ADR-0036`), which is why no new switch guards this route.

/** The part of `fetch` this route uses, so a test can answer without a network. */
export type FetchLike = (
  input: string,
  init?: { readonly signal?: AbortSignal; readonly headers?: Record<string, string> },
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly text: () => Promise<string>;
  readonly headers: { get: (name: string) => string | null };
}>;

/** What a caller asks for. */
export interface LinkTitleRequest {
  /** The address the reader asked about. */
  readonly url: string;
}

/** What the service answers with. */
export interface LinkTitleResult {
  readonly status: number;
  readonly body: unknown;
}

/** How long a page may take to answer. */
const TIMEOUT_MS = 8_000;

/**
 * Largest page read, in bytes.
 *
 * Half a megabyte: a page's `<head>` is a few kilobytes, and a title below a
 * megabyte of markup is a page this route is not going to find one in — reading
 * more of somebody else's document than the question needs is the thing the cap
 * exists to prevent.
 */
const MAX_PAGE_BYTES = 500_000;

/** `<title>` and what is inside it. */
const TITLE = /<title[^>]*>([\s\S]*?)<\/title>/iu;

/** The entities a title tends to carry. */
const ENTITIES: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/**
 * The title a page declares, tidied for a card.
 *
 * @param html - The page's text.
 * @returns The title, or `null` when it declares none.
 */
export const titleOf = (html: string): string | null => {
  const found = TITLE.exec(html)?.[1];
  if (found === undefined) {
    return null;
  }
  const decoded = found.replace(/&[a-z#0-9]+;/giu, (entity) => ENTITIES[entity.toLowerCase()] ?? entity);
  const tidy = decoded.replace(/\s+/gu, ' ').trim();
  return tidy === '' ? null : tidy.slice(0, 200);
};

/** The address, only when it is one this route may fetch. */
const httpUrlOf = (value: string): URL | null => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
};

/**
 * Reads one page's title.
 *
 * @param body - The request body, as it arrived.
 * @param deps - The `fetch` to use; real by default, injected in tests.
 * @returns The status and body to answer with.
 */
export const handleLinkTitle = async (
  body: unknown,
  deps: { readonly fetchImpl?: FetchLike } = {},
): Promise<LinkTitleResult> => {
  const asked = typeof body === 'object' && body !== null ? (body as Partial<LinkTitleRequest>).url : undefined;
  const url = httpUrlOf(typeof asked === 'string' ? asked.trim() : '');
  if (url === null) {
    return { status: 400, body: { error: '只取 http 或 https 的地址。' } };
  }

  const fetchImpl = deps.fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const answer = await fetchImpl(url.href, {
      signal: controller.signal,
      headers: { accept: 'text/html,application/xhtml+xml' },
    });
    if (!answer.ok) {
      return { status: 200, body: { title: null, host: url.host, error: `那个地址回了 ${answer.status}。` } };
    }

    const type = answer.headers?.get('content-type') ?? '';
    if (type !== '' && !/text\/html|application\/xhtml/iu.test(type)) {
      return { status: 200, body: { title: null, host: url.host, error: '那个地址不是网页。' } };
    }

    const html = await answer.text();
    if (html.length > MAX_PAGE_BYTES) {
      return { status: 200, body: { title: null, host: url.host, error: '那个页面太大了，没有读完。' } };
    }

    const title = titleOf(html);
    return title === null
      ? { status: 200, body: { title: null, host: url.host, error: '那个页面没有标题。' } }
      : { status: 200, body: { title, host: url.host } };
  } catch (cause) {
    const aborted = cause instanceof Error && cause.name === 'AbortError';
    return {
      status: 200,
      body: {
        title: null,
        host: url.host,
        error: aborted ? '那个地址没有在八秒内回答。' : '没能连上那个地址。',
      },
    };
  } finally {
    clearTimeout(timer);
  }
};
