// Talking to the calendar connector (`F-OI-006`, `ADR-0037`).
//
// A page cannot read a feed that lives on somebody else's origin, and the bridge
// is already the place for the things a browser cannot do (`ADR-0008`'s local
// service, `ADR-0023`'s trust boundary). This client asks it for one window and
// gets events back; nothing is cached, because a calendar is a view (`ADR-0028`)
// and a cache would be a second answer to "what is on Thursday".

/** One occurrence of one imported event. */
export interface FeedEvent {
  /** The feed's own identity for it. */
  readonly uid: string;
  /** What it is called. */
  readonly summary: string;
  /** Where it is, when the feed says. */
  readonly location: string | null;
  /** The feed's description, when it has one. */
  readonly description: string | null;
  /** Local day it starts on, `YYYY-MM-DD`. */
  readonly day: string;
  /** Minutes after midnight, or `null` for an all-day event. */
  readonly startMinutes: number | null;
  /** Minutes after midnight it ends, or `null`. */
  readonly endMinutes: number | null;
}

/** What reading one feed gave back. */
export interface FeedRead {
  /** The calendar's own name, when the feed carries one. */
  readonly name: string | null;
  /** The occurrences inside the window. */
  readonly events: readonly FeedEvent[];
  /** Whether anything was left out because the feed was too large. */
  readonly truncated: boolean;
}

/** One calendar this workspace offers to a subscriber. */
export interface PublishedFeed {
  /** Which source it carries: `planned`, `deadline`, `event` or `recorded`. */
  readonly source: string;
  /** The calendar's name, e.g. `OrgDown · 日程`. */
  readonly name: string;
  /** What it holds, in one line. */
  readonly description: string;
  /** The address to paste into a calendar application. */
  readonly url: string;
  /**
   * The address a phone on the same network would paste, when the workspace has
   * opened the feeds to the network (`ADR-0037` §4).
   */
  readonly lanUrl?: string;
}

/** What the service says about publishing. */
export interface PublishedFeeds {
  /** Whether publishing is turned on at all (`ORGDOWN_CALENDAR_TOKEN`). */
  readonly enabled: boolean;
  /**
   * Who decided that: the service's environment, the workspace's own file, or
   * nobody. The dialog needs it because the first cannot be changed from here.
   */
  readonly source: 'env' | 'workspace' | 'off';
  /**
   * Whether the local network may reach the feeds, and the address to paste.
   *
   * `address` is `null` when the machine has no network address: a URL that
   * cannot work is worse than one that is not offered.
   */
  readonly lan: { readonly enabled: boolean; readonly address: string | null };
  /** The addresses, empty when it is off. */
  readonly feeds: readonly PublishedFeed[];
}

/** Reading one subscribed calendar. */
export interface CalendarBridge {
  /**
   * Reads one feed for a window of days.
   *
   * Failures come back as a message rather than an exception, the way the agent
   * bridge does it: every failure here is something the user can act on (check
   * the address, check the network), and the message is written where the
   * request was made, which is the only place that knew the address.
   *
   * @param url - The subscribed address.
   * @param window - Local days, `from` included and `to` excluded.
   * @returns The feed's name and events, or an explanation.
   */
  readonly read: (
    url: string,
    window: { readonly from: string; readonly to: string },
  ) => Promise<{ readonly feed: FeedRead } | { readonly error: string }>;
  /**
   * Asks what this workspace offers to a subscriber.
   *
   * The page cannot know the token on its own — it is the service's, and it is
   * what makes the addresses unguessable — so the addresses come from the same
   * bridge that serves them.
   *
   * @returns The addresses, or an explanation.
   */
  readonly listFeeds: () => Promise<
    { readonly feeds: PublishedFeeds } | { readonly error: string }
  >;
  /**
   * Turns publishing on, off, or over.
   *
   * The switch and the token live with the service (`.orgdown/calendar.json`),
   * because the service is what serves the feed — writing them into the page's
   * own settings would be a second truth about the same thing. The answer is the
   * state that resulted, so the caller never has to guess.
   *
   * @param input - Whether it should be on, and whether to mint a new address.
   * @returns The new state, or an explanation.
   */
  readonly setPublishing: (
    input: { readonly enabled: boolean; readonly rotate?: boolean; readonly lan?: boolean },
  ) => Promise<{ readonly feeds: PublishedFeeds } | { readonly error: string }>;
}

/** The shape `fetch` has to have, so tests can answer without a network. */
export type FetchLike = (
  input: string,
  init?: { readonly method?: string; readonly headers?: Record<string, string>; readonly body?: string },
) => Promise<{ readonly ok: boolean; readonly status: number; readonly text: () => Promise<string> }>;

/**
 * Builds the calendar client.
 * @param baseUrl - Where the bridge answers, usually the page's own origin.
 * @param fetchImpl - `fetch`, injected in tests.
 * @returns The client.
 */
export const createCalendarBridge = (
  baseUrl: string,
  fetchImpl: FetchLike = fetch as unknown as FetchLike,
): CalendarBridge => ({
  read: async (url, window) => {
    try {
      const response = await fetchImpl(`${baseUrl}/calendar/feed`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url, from: window.from, to: window.to }),
      });
      const text = await response.text();
      const body = (() => {
        try {
          return JSON.parse(text) as Record<string, unknown>;
        } catch {
          return null;
        }
      })();

      if (!response.ok) {
        /*
         * A refusal the bridge explained is worth showing as it is: it knows
         * whether the address was refused, the host timed out, or the feed was
         * too large. A refusal it did not explain is almost always the bridge
         * not being there at all — a dev server with no API behind it answers
         * 404 with no body — and "读订阅日历失败（404）" would leave the user
         * with nothing to do about it.
         */
        return {
          error:
            typeof body?.error === 'string'
              ? body.error
              : `连不上本地 agent 桥接：订阅日历由它去读（见 docs/guides/ui-probes.md）。这一次它返回了 ${response.status}，没有说明原因。`,
        };
      }

      return {
        feed: {
          name: typeof body?.name === 'string' && body.name !== '' ? body.name : null,
          events: Array.isArray(body?.events) ? (body.events as FeedEvent[]) : [],
          truncated: body?.truncated === true,
        },
      };
    } catch {
      return { error: '连不上本地 agent 桥接：订阅日历由它去读（见 docs/guides/ui-probes.md）。' };
    }
  },
  listFeeds: async () => {
    try {
      const response = await fetchImpl(`${baseUrl}/calendar/feeds`);
      const text = await response.text();
      const body = (() => {
        try {
          return JSON.parse(text) as Record<string, unknown>;
        } catch {
          return null;
        }
      })();

      if (!response.ok) {
        return {
          error:
            typeof body?.error === 'string'
              ? body.error
              : `读不到发布地址（${response.status}）。`,
        };
      }

      const feeds = Array.isArray(body?.feeds) ? (body.feeds as PublishedFeed[]) : [];
      return {
        feeds: {
          enabled: body?.enabled === true,
          source: readSource(body?.source),
          lan: readLan(body?.lan),
          feeds,
        },
      };
    } catch {
      return { error: '连不上本地 agent 桥接：发布地址由它给出（见 docs/guides/ui-probes.md）。' };
    }
  },
  setPublishing: async (input) => {
    try {
      const response = await fetchImpl(`${baseUrl}/calendar/publish`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      const text = await response.text();
      const body = (() => {
        try {
          return JSON.parse(text) as Record<string, unknown>;
        } catch {
          return null;
        }
      })();

      if (!response.ok) {
        return {
          error:
            typeof body?.error === 'string'
              ? body.error
              : `改不了发布开关（${response.status}）。`,
        };
      }

      return {
        feeds: {
          enabled: body?.enabled === true,
          source: readSource(body?.source),
          lan: readLan(body?.lan),
          feeds: Array.isArray(body?.feeds) ? (body.feeds as PublishedFeed[]) : [],
        },
      };
    } catch {
      return { error: '连不上本地 agent 桥接：发布开关由它管（见 docs/guides/ui-probes.md）。' };
    }
  },
});

/**
 * Reads who owns the publishing switch.
 * @param value - Raw field.
 * @returns The source, defaulting to `off` when the answer does not say.
 */
const readSource = (value: unknown): PublishedFeeds['source'] =>
  value === 'env' || value === 'workspace' ? value : 'off';

/**
 * Reads the network switch out of an answer.
 * @param value - Raw field.
 * @returns The switch, defaulting to off when the answer does not say.
 */
const readLan = (value: unknown): PublishedFeeds['lan'] => {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  return {
    enabled: record.enabled === true,
    address: typeof record.address === 'string' && record.address !== '' ? record.address : null,
  };
};
