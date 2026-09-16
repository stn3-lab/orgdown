/**
 * Asking the bridge what a page calls itself (`F-OE-006` AC3, `ADR-0217`).
 *
 * A page of this application cannot read another origin, so the address the
 * reader pressed on goes to the local service, which reads one `<title>` and
 * answers with it. The address is all that is sent, and nothing is written: what
 * to do with the answer is the caller's decision (`ADR-0036` — the press is the
 * consent, which is why no switch guards this).
 *
 * Failures come back as a sentence rather than an exception, the way the
 * calendar connector does it: every one of them is something the reader can see
 * and act on ("那个页面没有标题"), and a card that could not be read is not an
 * error in the program.
 */

import type { FetchLike } from './agent-bridge';

/** What the bridge answered about one address. */
export interface LinkTitleAnswer {
  /** The page's title, or `null` when there is none to draw. */
  readonly title: string | null;
  /** The address's host, as the bridge read it; empty when there is no answer. */
  readonly host: string;
  /** Why there is no title, in the reader's words, or `null` when there is one. */
  readonly error: string | null;
}

/** Asking one address what it is called. */
export interface LinkCardBridge {
  /**
   * Reads one page's title.
   * @param url - The address, exactly as the document wrote it.
   * @returns The title and host, or a sentence saying why there is no title.
   */
  title(url: string): Promise<LinkTitleAnswer>;
}

/** What to say when the service itself did not answer. */
const UNREACHABLE = '没能连上本机的服务，标题没有取到。';

/** What to say when the service answered something this version cannot read. */
const UNREADABLE = '标题没有取到，服务回了一句读不懂的话。';

/**
 * Creates the client.
 *
 * @param baseUrl - Origin of the bridge; empty means same-origin, which is how
 *   both the development server and the packaged application reach it.
 * @param fetchImpl - Fetch implementation, injectable for tests.
 * @returns The client.
 */
export const createLinkCardBridge = (
  baseUrl: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): LinkCardBridge => ({
  title: async (url) => {
    let response;
    try {
      response = await fetchImpl(`${baseUrl}/links/title`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url }),
      });
    } catch {
      return { title: null, host: '', error: UNREACHABLE };
    }

    const text = await response.text();
    let body: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(text);
      body = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
    } catch {
      body = null;
    }
    if (body === null) {
      return { title: null, host: '', error: UNREADABLE };
    }

    const title = typeof body.title === 'string' && body.title.trim() !== '' ? body.title : null;
    return {
      title,
      host: typeof body.host === 'string' ? body.host : '',
      /*
       * The route answers 200 with a sentence when the page has no title, and
       * 400 with one when it was never a page this route may fetch. Both are the
       * same thing to the reader, so both end up in the same place.
       */
      error:
        title === null
          ? typeof body.error === 'string' && body.error !== ''
            ? body.error
            : `服务回了 ${response.status}，标题没有取到。`
          : null,
    };
  },
});
