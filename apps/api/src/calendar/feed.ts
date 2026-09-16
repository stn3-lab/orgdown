// Fetching a subscribed calendar (`F-OI-006`, `ADR-0037`).
//
// This is the only place in OrgDown that reaches the network on the user's
// behalf, so it is written like the boundary it is:
//
// * **only the address the user configured**, parsed as `http:`/`https:` — a
//   `file:` URL is not a calendar, and following one would be this service
//   reading the user's disk on the strength of a link;
// * **a timeout and a size cap**, because a feed that never answers or never
//   ends would hang a request the user made from a page;
// * **no writing, ever** — the answer is events, and the caller decides what to
//   show (`ADR-0028` alternative: a calendar is a view, not a store);
// * **no credentials**: a subscribed address is public by construction, which is
//   exactly why the first connector is ICS and not OAuth (`ADR-0028`).

import { parseIcs, type IcsFeed } from './ics.ts';

/** The shape a `fetch` has to have, so tests can answer without a network. */
export type FetchLike = (
  url: string,
  init?: { readonly signal?: AbortSignal; readonly headers?: Readonly<Record<string, string>> },
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly text: () => Promise<string>;
  readonly headers?: { get(name: string): string | null };
}>;

/** What a caller asks for. */
export interface CalendarFeedRequest {
  /** The subscribed address. */
  readonly url: string;
  /** First local day wanted, `YYYY-MM-DD`, included. */
  readonly from: string;
  /** Last local day wanted, `YYYY-MM-DD`, excluded. */
  readonly to: string;
}

/** What the service answers with. */
export interface CalendarFeedResult {
  readonly status: number;
  readonly body: unknown;
}

/** How long a feed may take to answer. */
const TIMEOUT_MS = 10_000;

/** Largest feed read, in bytes: a busy year of a shared calendar is far below. */
const MAX_FEED_BYTES = 4_000_000;

/** Largest window asked for, in days: a year of view is not a calendar request. */
const MAX_WINDOW_DAYS = 400;

/** A local day, as the request has to spell it. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** How many days apart two local days are. */
const daysBetween = (from: string, to: string): number =>
  Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86_400_000);

/**
 * Reads a subscribed calendar.
 *
 * @param body - The request body, as it arrived.
 * @param deps - The `fetch` to use; real by default, injected in tests.
 * @returns The status and body to answer with.
 */
export const handleCalendarFeed = async (
  body: unknown,
  deps: { readonly fetchImpl?: FetchLike } = {},
): Promise<CalendarFeedResult> => {
  const request = (typeof body === 'object' && body !== null ? body : {}) as Partial<CalendarFeedRequest>;
  const { url, from, to } = request;

  if (typeof url !== 'string' || typeof from !== 'string' || typeof to !== 'string') {
    return { status: 400, body: { error: 'A feed request needs a url, a from and a to.' } };
  }

  let address: URL;
  try {
    address = new URL(url);
  } catch {
    return { status: 400, body: { error: '地址不是一个 URL。' } };
  }
  if (address.protocol !== 'http:' && address.protocol !== 'https:') {
    return { status: 400, body: { error: '只支持 http 或 https 的订阅地址。' } };
  }
  if (!DAY.test(from) || !DAY.test(to)) {
    return { status: 400, body: { error: 'from 和 to 要写成 YYYY-MM-DD。' } };
  }
  const span = daysBetween(from, to);
  if (span <= 0 || span > MAX_WINDOW_DAYS) {
    return { status: 400, body: { error: `时间范围要在 1 到 ${MAX_WINDOW_DAYS} 天之间。` } };
  }

  const doFetch = deps.fetchImpl ?? (fetch as unknown as FetchLike);
  let text: string;
  try {
    const response = await doFetch(address.href, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'text/calendar, text/plain;q=0.8' },
    });
    if (!response.ok) {
      return {
        status: 502,
        body: { error: `订阅地址返回了 ${response.status}。检查一下地址是否需要登录或已经失效。` },
      };
    }
    const declared = Number(response.headers?.get('content-length') ?? '');
    if (Number.isFinite(declared) && declared > MAX_FEED_BYTES) {
      return { status: 502, body: { error: '订阅内容太大，读不了。' } };
    }
    text = await response.text();
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    return {
      status: 502,
      body: {
        error: timedOut
          ? '订阅地址超时没有回应。'
          : '连不上订阅地址。检查网络，或地址是否还对外公开。',
      },
    };
  }

  if (text.length > MAX_FEED_BYTES) {
    return { status: 502, body: { error: '订阅内容太大，读不了。' } };
  }
  if (!text.includes('BEGIN:VCALENDAR')) {
    return {
      status: 502,
      body: { error: '这个地址返回的不是日历文件（没有 BEGIN:VCALENDAR）。' },
    };
  }

  const feed: IcsFeed = parseIcs(text, { from, to });
  return { status: 200, body: feed };
};
