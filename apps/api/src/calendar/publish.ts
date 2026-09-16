/**
 * Publishing the workspace as a calendar feed (`F-OI-006`, `ADR-0037` §3–4).
 *
 * The other direction of the same connector: instead of reading somebody else's
 * calendar, this hands out an address that Calendar, Outlook or anything else
 * can subscribe to. Nothing is stored — the feed is generated from the files on
 * every request — so there is no second copy of anything and nothing to
 * reconcile: the file always wins and a stale calendar is merely stale.
 *
 * Three rules shape what comes out, and all three are about not being clever:
 *
 * * **one feed per source** (`计划` / `截止` / `日程` / `时间记录`), so "only my
 *   meetings" is a choice of address rather than a filter somebody has to write;
 * * **only what the file says**, in the vocabulary the file uses: a `SCHEDULED:`
 *   day is a whole-day event, an `SCHEDULED:` *time* is not invented from it, a
 *   `CLOCK:` interval is what actually happened;
 * * **a bounded window** — a year back, two years on. A feed is a calendar, not a
 *   backup of a life, and an unbounded one is both slow and a privacy decision
 *   nobody made.
 *
 * Identity is the load-bearing part. Every event's `UID` is built from the id the
 * file already carries (`:ID:` for an entry, the slug for a note, plus what the
 * record is), so a subscriber updates the event it saw last time. An id that
 * changed between two fetches would show up as a second event rather than an
 * edit, which is the one failure a subscription cannot recover from.
 */

import { createHash } from 'node:crypto';
import { extractTasks, readClockIntervals, readStamps } from '@orgdown/orgdown-core';
import {
  readWorkspaceDocuments,
  type WorkspaceDocument,
} from '../workspace/read-workspace.ts';
import { writeIcs, type IcsEvent } from './write-ics.ts';

/** Which of the calendar's sources a feed carries. */
export type CalendarFeedSource = 'planned' | 'deadline' | 'event' | 'recorded';

/** One feed, and what its calendar is called in a subscriber's calendar list. */
export interface CalendarFeed {
  readonly source: CalendarFeedSource;
  /** The calendar's name, e.g. `OrgDown · 日程`. */
  readonly name: string;
  /** What the feed holds, in one line, for the dialog that hands out addresses. */
  readonly description: string;
}

/** The feeds a workspace publishes, in the order the calendar lists them. */
export const CALENDAR_FEEDS: readonly CalendarFeed[] = [
  {
    source: 'planned',
    name: 'OrgDown · 计划',
    description: '任务打算开始的那一天（SCHEDULED:）',
  },
  {
    source: 'deadline',
    name: 'OrgDown · 截止',
    description: '任务必须完成的那一天（DEADLINE:）',
  },
  {
    source: 'event',
    name: 'OrgDown · 日程',
    description: '写在文件里的约定（带时间的戳）',
  },
  {
    source: 'recorded',
    name: 'OrgDown · 时间记录',
    description: '真的发生过的时段（CLOCK:）',
  },
];

/**
 * Whether a path segment names a feed.
 * @param value - Candidate value.
 * @returns `true` when it is one of them.
 */
export const isCalendarFeedSource = (value: string): value is CalendarFeedSource =>
  CALENDAR_FEEDS.some((feed) => feed.source === value);

/** How far back the feed reaches, in days. */
export const FEED_DAYS_BACK = 366;

/** How far forward the feed reaches, in days. */
export const FEED_DAYS_FORWARD = 730;

/** The window a feed covers, as local days, `to` exclusive. */
export interface FeedWindow {
  readonly from: string;
  readonly to: string;
}

/** A local day, `YYYY-MM-DD`. */
const dayOf = (at: Date): string => {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
};

/** A local day shifted by whole days. */
const shiftDay = (day: string, days: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year as number, (month as number) - 1, (date as number) + days);
  return dayOf(at);
};

/**
 * The days a feed covers.
 * @param now - The moment the feed is generated.
 * @returns The window, `from` included and `to` exclusive.
 */
export const feedWindow = (now: Date): FeedWindow => {
  const today = dayOf(now);
  return { from: shiftDay(today, -FEED_DAYS_BACK), to: shiftDay(today, FEED_DAYS_FORWARD) };
};

/** Whether a day is inside the window. */
const inWindow = (day: string, window: FeedWindow): boolean =>
  day >= window.from && day < window.to;

/**
 * The words of the line a record sits on, with its own timestamps removed.
 *
 * A `CLOCK:` line and a bare timestamp say *when*, never *what*; the what is the
 * line they belong to, which is the rule Org itself uses. Empty when the line was
 * only a timestamp, in which case the caller falls back to the document's title.
 *
 * @param text - Document text.
 * @param lineIndex - Zero-based line to read.
 * @returns The words, or an empty string.
 */
const wordsOnLine = (text: string, lineIndex: number): string =>
  (text.split('\n')[lineIndex] ?? '')
    .replace(/[<[][^<>[\]]*[>\]]/g, '')
    .replace(/^\s*[*+-]+\s*/, '')
    .replace(/^\s*(?:TODO|DONE|WAITING|NEXT)\b:?\s*/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s:–—-]+$/, '')
    .trim();

/**
 * The nearest heading or checkbox above a line, which is the task a clock ran on.
 * @param text - Document text.
 * @param lineIndex - Where to start looking upwards.
 * @returns The words of that line, or an empty string.
 */
const ownerOf = (text: string, lineIndex: number): string => {
  const lines = text.split('\n');
  for (let index = lineIndex - 1; index >= 0; index -= 1) {
    const line = lines[index] ?? '';
    if (/^\*+\s/.test(line) || /^\s*[-+*]\s+\[/.test(line)) {
      return wordsOnLine(text, index);
    }
  }
  return '';
};

/**
 * Everything a feed carries, derived from the workspace's own files.
 *
 * @param source - Which feed.
 * @param documents - The workspace, already parsed into documents.
 * @param window - The days to publish.
 * @returns The events, earliest first.
 */
export const eventsFor = (
  source: CalendarFeedSource,
  documents: readonly WorkspaceDocument[],
  window: FeedWindow,
): readonly IcsEvent[] => {
  const events: IcsEvent[] = [];

  for (const document of documents) {
    const id = `${document.kind}:${document.id}`;
    const title = document.title.trim() === '' ? id : document.title.trim();

    if (source === 'planned' || source === 'deadline') {
      for (const task of extractTasks(document.text)) {
        const planning = source === 'planned' ? task.scheduled : task.deadline;
        if (planning === null || planning === undefined || !inWindow(planning.day, window)) {
          continue;
        }
        events.push({
          uid: `${id}:${source}:${task.lineIndex}`,
          summary: task.text,
          // A plan is a day, not an hour: the file said when it starts, and
          // nothing said how long it takes.
          day: planning.day,
          startMinutes: null,
          endMinutes: null,
          modifiedAt: document.modifiedAt,
        });
      }
      continue;
    }

    if (source === 'event') {
      const lines = document.text.split('\n');
      for (const [index, stamp] of readStamps(document.text).entries()) {
        const line = lines[stamp.lineIndex] ?? '';
        /*
         * Only a *timed* stamp is an appointment, and never one that belongs to
         * another source: a clock line's stamps are its start and end, and a
         * planning line's stamp is a date the task already carries. Publishing
         * those here would put the same fact on the calendar twice — and would
         * turn "this is due on Friday" into a meeting on Friday.
         */
        if (
          stamp.startMinutes === null ||
          /^\s*CLOCK:/i.test(line) ||
          /^\s*(SCHEDULED|DEADLINE|CLOSED):/i.test(line) ||
          !inWindow(stamp.day, window)
        ) {
          continue;
        }
        events.push({
          uid: `${id}:stamp:${stamp.lineIndex}:${stamp.column}:${index}`,
          /*
           * An appointment that was kept from somebody else's feed publishes
           * under the identity it arrived with (`ADR-0148`): the subscriber that
           * knows the original updates it, and one that does not sees a normal
           * event. Only the document's own drawer can say this, and only for a
           * stamp — the two are the same record.
           */
          globalUid: document.properties.get('CALENDAR_UID') ?? null,
          summary: wordsOnLine(document.text, stamp.lineIndex) || title,
          day: stamp.day,
          startMinutes: stamp.startMinutes,
          endMinutes: stamp.endMinutes,
          modifiedAt: document.modifiedAt,
        });
      }
      continue;
    }

    const now = new Date();
    for (const interval of readClockIntervals(document.text, undefined, { now })) {
      const day = dayOf(interval.startedAt);
      if (!inWindow(day, window)) {
        continue;
      }
      const owner = ownerOf(document.text, interval.lineIndex);
      events.push({
        uid: `${id}:clock:${interval.startedAt.toISOString()}`,
        summary: owner === '' ? title : owner,
        day,
        startMinutes: interval.startedAt.getHours() * 60 + interval.startedAt.getMinutes(),
        endMinutes:
          interval.endedAt === null
            ? null
            : interval.endedAt.getHours() * 60 + interval.endedAt.getMinutes(),
        /*
         * The file's own time, and only when the reader could not say: when the
         * work *ended* is not when the record was *written* — the file was
         * written after it, and `LAST-MODIFIED` is about the record.
         */
        modifiedAt: document.modifiedAt ?? interval.endedAt ?? interval.startedAt,
      });
    }
  }

  return events.sort(
    (left, right) =>
      left.day.localeCompare(right.day) ||
      (left.startMinutes ?? 0) - (right.startMinutes ?? 0) ||
      left.summary.localeCompare(right.summary),
  );
};

/**
 * The instant a feed carrying these events claims for itself.
 *
 * Not "now". A subscriber polls on its own schedule, and the answer to two
 * polls of unchanged files has to be the same document — otherwise every poll
 * carries a new `ETag`, `If-None-Match` never matches, and the `304` that
 * `ADR-0037` §3 promises is unreachable in production while the tests (which
 * inject a fixed clock) never notice.
 *
 * So it is a fact about the files: the newest moment one of the records being
 * published was written. Only the documents that *produced* events count, so a
 * file this feed does not publish cannot invalidate it, and a workspace whose
 * only change is elsewhere keeps answering `304`.
 *
 * @param events - What the feed will carry.
 * @param fallback - The moment to claim when no record has a time: an empty or
 *   unreadable feed, where nothing is written that could depend on it.
 * @returns The instant every `DTSTAMP` in the feed carries.
 */
export const stampOf = (events: readonly IcsEvent[], fallback: Date): Date =>
  newestOf(events) ?? fallback;

/**
 * The newest moment among the records, or `null` when none of them has one.
 *
 * The same answer as {@link stampOf} without an invented fallback, for the one
 * caller that may honestly have nothing to say: a feed with no records cannot
 * give a `Last-Modified`, and a `Last-Modified` that moved on every request
 * would be the same mistake in an HTTP header.
 *
 * @param events - What the feed will carry.
 * @returns The newest time, or `null`.
 */
export const newestOf = (events: readonly IcsEvent[]): Date | null =>
  events.reduce<Date | null>((newest, event) => {
    const at = event.modifiedAt ?? null;
    if (at === null) {
      return newest;
    }
    return newest === null || at > newest ? at : newest;
  }, null);

/** What the publisher needs to know about the machine it runs on. */
export interface PublishContext {
  /** Workspace root, or `null` when the user has not named one. */
  readonly workspace: string | null;
  /** The token that makes the address unguessable, or `null` when publishing is off. */
  readonly token: string | null;
  /** The moment the feed is generated; injected so tests are not clock-dependent. */
  readonly now?: Date;
  /** IANA zone the wall-clock times belong to; the machine's own by default. */
  readonly timeZone?: string;
  /** Test seam: how the workspace is read. */
  readonly read?: (workspace: string) => Promise<readonly WorkspaceDocument[]>;
}

/** A feed, ready to send. */
export interface CalendarAnswer {
  readonly kind: 'calendar';
  readonly status: 200 | 304;
  /** The document, or an empty string for a `304`. */
  readonly text: string;
  /** Validator a subscriber sends back in `If-None-Match`. */
  readonly etag: string;
  /**
   * When the records in this feed were last written, or `null` for a feed with
   * no records: what a subscriber sends back in `If-Modified-Since`, and the
   * same instant the body's `DTSTAMP` carries.
   */
  readonly lastModified: Date | null;
}

/** A refusal, in the shape every other endpoint uses. */
export interface CalendarRefusal {
  readonly kind: 'json';
  readonly status: number;
  readonly body: unknown;
}

/** What the tunnel of failures answers with. */
const refusal = (status: number, error: string): CalendarRefusal => ({
  kind: 'json',
  status,
  body: { error },
});

/**
 * Answers one request for a feed.
 *
 * The three ways to fail are answered as one: **publishing is off** (`404`, with
 * the sentence that says what to set), **the token is wrong** (also `404` — an
 * address that is not the right one should not confirm that a right one exists),
 * and **there is no workspace** (`409`, which is a different problem with a
 * different fix). Every one of them is a sentence a person can act on.
 *
 * @param input - The token from the path, which feed, and what the subscriber
 *   already has (a validator, a date, or both).
 * @param context - Workspace, token and clock.
 * @returns The feed, or the reason there is none.
 */
export const handleCalendarPublish = async (
  input: {
    readonly token: string;
    readonly source: string;
    readonly ifNoneMatch?: string | null;
    readonly ifModifiedSince?: Date | null;
  },
  context: PublishContext,
): Promise<CalendarAnswer | CalendarRefusal> => {
  if (context.token === null) {
    return refusal(
      404,
      '这个服务没有开启日历发布。在日历页的「订阅日历」里打开发布，或者用 ORGDOWN_CALENDAR_TOKEN 启动它。',
    );
  }
  if (input.token !== context.token) {
    return refusal(404, '没有这个地址。');
  }
  if (!isCalendarFeedSource(input.source)) {
    return refusal(404, `没有名为 ${input.source} 的日历。`);
  }
  if (context.workspace === null) {
    return refusal(
      409,
      '这个服务还不知道你的工作区在哪，所以没有文件可以发布。设置 ORGDOWN_WORKSPACE 指向工作区目录。',
    );
  }

  const now = context.now ?? new Date();
  const window = feedWindow(now);
  const read = context.read ?? readWorkspaceDocuments;
  const documents = await read(context.workspace);
  const feed = CALENDAR_FEEDS.find((candidate) => candidate.source === input.source) as CalendarFeed;
  const events = eventsFor(feed.source, documents, window);
  const text = writeIcs(events, {
    name: feed.name,
    /*
     * The window still moves with the clock — a feed covers "a year back, two
     * years on" from today — but what the document *says* about itself comes
     * from the files (`stampOf`).
     */
    stamp: stampOf(events, now),
    timeZone: context.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const etag = `W/"${createHash('sha1').update(text).digest('hex')}"`;
  /*
   * What the HTTP header may say, which is the file's time only as long as that
   * time is not in the future: RFC 9110 §8.8.2.1 forbids a `Last-Modified` later
   * than the moment the answer is written, because a validator from the future
   * poisons every cache that reads it. A file dated ahead of this machine — a
   * clock that was wrong when it was written — is announced as now instead.
   *
   * The document keeps the file's own instant: that is the calendar's claim
   * about its data, and RFC 5545 does not constrain it this way.
   */
  const newest = newestOf(events);
  const lastModified = newest !== null && newest > now ? now : newest;

  if (input.ifNoneMatch !== undefined && input.ifNoneMatch !== null && input.ifNoneMatch === etag) {
    return { kind: 'calendar', status: 304, text: '', etag, lastModified };
  }
  /*
   * The same question in an older spelling, for a subscriber that kept only the
   * date. RFC 9110 requires `If-Modified-Since` to be ignored when the request
   * carries `If-None-Match`, so a validator that did *not* match still gets the
   * document, whatever the date says.
   */
  if (
    (input.ifNoneMatch === undefined || input.ifNoneMatch === null) &&
    lastModified !== null &&
    input.ifModifiedSince !== undefined &&
    input.ifModifiedSince !== null &&
    // HTTP dates have second precision, so a file written inside the same
    // second as the copy the subscriber holds is not newer than it.
    Math.floor(lastModified.getTime() / 1000) <= Math.floor(input.ifModifiedSince.getTime() / 1000)
  ) {
    return { kind: 'calendar', status: 304, text: '', etag, lastModified };
  }
  return { kind: 'calendar', status: 200, text, etag, lastModified };
};
