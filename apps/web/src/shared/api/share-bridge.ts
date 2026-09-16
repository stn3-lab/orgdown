// Talking to the local service about published notes (`F-OI-004`, `ADR-0050`).
//
// The token is the service's: it is what makes an address unguessable, and it
// lives in `.orgdown/shares.json` beside the workspace, which only the service
// can read. So the page asks the bridge for the links rather than inventing
// them, and the bridge is already the place for what a page cannot do
// (`ADR-0008`, `ADR-0023`).

/** One published note. */
export interface ShareLink {
  /** The note's slug, which is what the address ends with. */
  readonly slug: string;
  /** When it was first published, ISO. */
  readonly createdAt: string;
  /** When it stops working, ISO, or `null` for "until taken back" (`AC4`). */
  readonly expiresAt: string | null;
  /** Whether the page asks for a password (`AC3`). The hash never leaves the service. */
  readonly locked: boolean;
  /** Whether search engines may list it (`AC11`, `ADR-0066`). */
  readonly indexable: boolean;
  /** The address to send someone. */
  readonly url: string;
  /**
   * The address a device on the same network would open, when the workspace has
   * opened published pages to the network (`ADR-0050`).
   */
  readonly lanUrl?: string;
}

/** What the service says about publishing. */
export interface ShareState {
  /** The published notes, oldest first. */
  readonly links: readonly ShareLink[];
  /**
   * Whether the local network may reach them, and the address to hand out.
   *
   * `address` is `null` when the machine has no network address: an address that
   * cannot work is worse than one that is not offered.
   */
  readonly lan: { readonly enabled: boolean; readonly address: string | null };
}

/** The shape `fetch` has to have, so tests can answer without a network. */
export type FetchLike = (
  input: string,
  init?: {
    readonly method?: string;
    readonly headers?: Record<string, string>;
    readonly body?: string;
  },
) => Promise<{ readonly ok: boolean; readonly status: number; readonly text: () => Promise<string> }>;

/** Publishing notes, as the page can ask for it. */
export interface ShareBridge {
  /**
   * What this workspace has published.
   * @returns The links, or an explanation.
   */
  readonly list: () => Promise<{ readonly state: ShareState } | { readonly error: string }>;
  /**
   * Publishes a note, or keeps the address it already had.
   *
   * @param slug - The note to publish.
   * @param options - Whether the network may reach published pages.
   * @returns The new state, or an explanation.
   */
  readonly publish: (
    slug: string,
    options?: {
      /** Whether the network may reach published pages (`ADR-0050`). */
      readonly lan?: boolean;
      /** Days from now, or `null` for 永久 (`AC4`). */
      readonly expiresInDays?: number | null;
      /** A password to ask for, or `null`/`''` to remove one (`AC3`). */
      readonly password?: string | null;
      /**
       * Whether search engines may list this page (`AC11`, `ADR-0066`).
       *
       * Off unless the publisher says so: the address is the secret, and a page
       * in a search result is a page whose secret has been spent.
       */
      readonly indexable?: boolean;
    },
  ) => Promise<{ readonly state: ShareState } | { readonly error: string }>;
  /**
   * Takes a note back off the network.
   *
   * @param slug - The note to stop publishing.
   * @returns The new state, or an explanation.
   */
  readonly revoke: (slug: string) => Promise<{ readonly state: ShareState } | { readonly error: string }>;
}

/**
 * Builds the share client.
 *
 * @param baseUrl - Where the bridge answers, usually the page's own origin.
 * @param fetchImpl - `fetch`, injected in tests.
 * @returns The client.
 */
export const createShareBridge = (
  baseUrl: string,
  fetchImpl: FetchLike = fetch,
): ShareBridge => {
  /**
   * One call, with the failures the service can answer written where the request
   * was made — the only place that knows what the user was trying to do.
   *
   * @param path - Route, relative to the bridge.
   * @param method - HTTP method.
   * @param body - JSON body, when there is one.
   * @returns The state, or an explanation.
   */
  const call = async (
    path: string,
    method: 'GET' | 'POST',
    body?: unknown,
  ): Promise<{ readonly state: ShareState } | { readonly error: string }> => {
    try {
      const response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        ...(body === undefined
          ? {}
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      const text = await response.text();
      if (!response.ok) {
        let reason = text;
        try {
          const parsed = JSON.parse(text) as { readonly error?: string };
          reason = parsed.error ?? text;
        } catch {
          // A body that is not JSON is already an explanation.
        }
        return { error: reason === '' ? `分享服务答了 ${response.status}。` : reason };
      }
      return { state: JSON.parse(text) as ShareState };
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : '分享服务没有回答。',
      };
    }
  };

  return {
    list: () => call('/share/links', 'GET'),
    publish: (slug, options) => call('/share/publish', 'POST', { slug, ...options }),
    revoke: (slug) => call('/share/revoke', 'POST', { slug }),
  };
};
