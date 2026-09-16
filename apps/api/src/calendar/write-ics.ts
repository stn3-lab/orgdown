/**
 * Writing an iCalendar feed (`F-OI-006`, `ADR-0037` §3).
 *
 * The other half of `ics.ts`: that module reads a calendar somebody else
 * published, this one writes one. Both sides are one format (RFC 5545), which is
 * the whole reason the connector is cheap — one implementation of the wire, two
 * directions.
 *
 * What is written is deliberately small: `VEVENT`s, no `VTODO` (the applications
 * that subscribe do not read them) and no `VALARM` (subscribed feeds mostly
 * ignore them), so the feed promises nothing it cannot keep. Identity is the
 * part that matters: a `UID` built from the id the file already carries, so a
 * subscriber updates the event it saw last time instead of adding a second one.
 */

/** One thing to publish. */
export interface IcsEvent {
  /** The file's own id for it, without any suffix. */
  readonly uid: string;
  /**
   * A `UID` that is already global, written verbatim instead (`ADR-0148`).
   *
   * A record copied from somebody else's feed keeps **their** identifier in its
   * drawer, and handing that one back is what makes a subscriber update the
   * event it already has rather than being given a second one. Everything else
   * gets this workspace's domain appended ({@link IcsWriteOptions.uidDomain}),
   * because OrgDown's own ids are local to one workspace.
   */
  readonly globalUid?: string | null;
  /** What it is called. */
  readonly summary: string;
  /** The line the record came from, when there is more to say. */
  readonly description?: string | null;
  /** Local day it sits on, `YYYY-MM-DD`. */
  readonly day: string;
  /** Minutes after local midnight, or `null` for something that is a whole day. */
  readonly startMinutes: number | null;
  /** Minutes after midnight it ends, or `null` when it names only a start. */
  readonly endMinutes: number | null;
  /** When the record was last written, for `LAST-MODIFIED`. */
  readonly modifiedAt?: Date | null;
}

/** What the feed says about itself. */
export interface IcsWriteOptions {
  /** The calendar's name, as a subscriber's calendar list shows it. */
  readonly name: string;
  /**
   * The instant the feed carries: the same `DTSTAMP` on every event.
   *
   * It is **when the data was last written**, not when the request arrived. A
   * generated feed is a function of the files, and a stamp that moves with the
   * clock makes two polls of unchanged files different documents — which is the
   * `ETag` a subscriber sends back, so it could never match (`ADR-0037` §3).
   */
  readonly stamp: Date;
  /**
   * IANA zone the wall-clock times below belong to, e.g. `Asia/Shanghai`.
   *
   * The times in the files are wall-clock times in the user's own zone — the file
   * said `09:30` and that is what a reader should see — so they leave with a
   * `TZID` rather than converted to UTC behind the user's back.
   */
  readonly timeZone: string;
  /** Domain appended to every id to make a global `UID`. */
  readonly uidDomain?: string;
}

/** How long a line may be before it is folded, per RFC 5545 §3.1. */
const MAX_LINE_OCTETS = 75;

/** Where an event's `UID` is anchored: our ids are local to one workspace. */
const DEFAULT_UID_DOMAIN = 'orgdown';

/**
 * Escapes a value for a `TEXT` property.
 *
 * RFC 5545 §3.3.11: backslash, semicolon and comma are special, and a newline is
 * written as `\n`. Anything else is the user's own words and stays byte for byte
 * — including the Chinese, which is why this is done on the string rather than on
 * an escaped buffer.
 *
 * @param value - Raw text.
 * @returns The escaped text.
 */
export const escapeIcsText = (value: string): string =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');

/**
 * Folds one content line to the 75-octet limit.
 *
 * Counted in **octets**, not characters: a line of Chinese is three bytes a
 * character, and a client that refuses a long line refuses the whole feed. A
 * continuation starts with a single space, which is not part of the value.
 *
 * @param line - One unfolded content line.
 * @returns The same line, folded.
 */
export const foldIcsLine = (line: string): readonly string[] => {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= MAX_LINE_OCTETS) {
    return [line];
  }

  const folded: string[] = [];
  let start = 0;
  // The first line may use 75 octets; continuations lose one to the leading
  // space. Cutting at a byte boundary can split a character, so the pieces are
  // assembled from the original string by re-walking it.
  while (start < bytes.length) {
    const limit = folded.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    let end = Math.min(start + limit, bytes.length);
    // Never cut in the middle of a UTF-8 sequence: a byte starting with 10xxxxxx
    // is a continuation, so step back until the next one is not.
    while (end < bytes.length && (bytes[end] as number) >= 0x80 && (bytes[end] as number) < 0xc0) {
      end -= 1;
    }
    const piece = bytes.subarray(start, end).toString('utf8');
    folded.push(folded.length === 0 ? piece : ` ${piece}`);
    start = end;
  }
  return folded;
};

/** `YYYYMMDD` for a local day. */
const dateOf = (day: string): string => day.replace(/-/g, '');

/** `YYYYMMDDTHHMMSS` for a local day and minutes after midnight. */
const dateTimeOf = (day: string, minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${dateOf(day)}T${pad(hours)}${pad(rest)}00`;
};

/** `YYYYMMDDTHHMMSSZ` for an instant. */
const instantOf = (at: Date): string => `${at.toISOString().replace(/[-:]/g, '').split('.')[0]}Z`;

/** The day after a local day, for the exclusive end of an all-day event. */
const dayAfter = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const next = new Date(Date.UTC(year as number, (month as number) - 1, (date as number) + 1));
  return next.toISOString().slice(0, 10);
};

/**
 * How far a zone is from UTC at one moment, in `±HHMM`.
 *
 * Read from the runtime's own zone data rather than from a table of our own: the
 * machine already knows what `Asia/Shanghai` meant on that day, and a hand-kept
 * copy is a second answer that goes stale.
 *
 * @param timeZone - IANA zone name.
 * @param at - The moment to ask about.
 * @returns The offset as RFC 5545 writes it.
 */
const offsetOf = (timeZone: string, at: Date): string => {
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    }).format(at);
    const match = /GMT([+-])(\d{2}):(\d{2})/.exec(formatted);
    if (match !== null) {
      return `${match[1]}${match[2]}${match[3]}`;
    }
  } catch {
    // An unknown zone is not a reason to refuse to publish: the fallback below
    // writes the wall-clock times as they are, which is what the file said.
  }
  return '+0000';
};

/**
 * The one `VTIMEZONE` the feed declares.
 *
 * A *placeholder* rather than a rule: its `TZID` names a real IANA zone, and
 * every application that subscribes knows that zone already and uses its own
 * transitions for it. Writing the transitions ourselves would mean shipping a
 * copy of the world's timezone database and being wrong the next time a country
 * changes its rules; naming the zone and letting the client do the rest is what
 * exports from real calendar software do too.
 *
 * @param timeZone - IANA zone name.
 * @param stamp - The instant the feed carries, which fixes the offset.
 * @returns The lines of the component, without folding.
 */
const timeZoneLines = (timeZone: string, stamp: Date): readonly string[] => {
  const offset = offsetOf(timeZone, stamp);
  return [
    'BEGIN:VTIMEZONE',
    `TZID:${timeZone}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    `TZOFFSETFROM:${offset}`,
    `TZOFFSETTO:${offset}`,
    'END:STANDARD',
    'END:VTIMEZONE',
  ];
};

/**
 * Writes one event as content lines.
 * @param event - What to publish.
 * @param options - Feed identity.
 * @returns The lines, in the order a client expects them.
 */
const eventLines = (event: IcsEvent, options: IcsWriteOptions): readonly string[] => {
  const lines = [
    'BEGIN:VEVENT',
    /*
     * A copied event keeps the identity it arrived with, verbatim: it was global
     * before this workspace ever saw it, and suffixing it would be a new event to
     * everybody already subscribed to the original (`ADR-0148`).
     */
    `UID:${event.globalUid ?? `${event.uid}@${options.uidDomain ?? DEFAULT_UID_DOMAIN}`}`,
    `DTSTAMP:${instantOf(options.stamp)}`,
    `SUMMARY:${escapeIcsText(event.summary)}`,
  ];

  if (event.startMinutes === null) {
    /*
     * A date with no time is a day, and `VALUE=DATE` is how a calendar says so.
     * `DTEND` is exclusive in the format, which is why it is the day after.
     */
    lines.push(`DTSTART;VALUE=DATE:${dateOf(event.day)}`);
    lines.push(`DTEND;VALUE=DATE:${dateOf(dayAfter(event.day))}`);
  } else {
    lines.push(`DTSTART;TZID=${options.timeZone}:${dateTimeOf(event.day, event.startMinutes)}`);
    if (event.endMinutes !== null && event.endMinutes > event.startMinutes) {
      // A single instant gets no `DTEND`: the format says an event without one
      // has no duration, which is what "at 09:00" means.
      lines.push(`DTEND;TZID=${options.timeZone}:${dateTimeOf(event.day, event.endMinutes)}`);
    }
  }

  if (event.description !== undefined && event.description !== null && event.description !== '') {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  }
  if (event.modifiedAt !== undefined && event.modifiedAt !== null) {
    lines.push(`LAST-MODIFIED:${instantOf(event.modifiedAt)}`);
  }

  lines.push('END:VEVENT');
  return lines;
};

/**
 * Writes a feed.
 *
 * @param events - What to publish, in the order it should appear.
 * @param options - The feed's name, instant and zone.
 * @returns The iCalendar document, CRLF-terminated as the format requires.
 */
export const writeIcs = (
  events: readonly IcsEvent[],
  options: IcsWriteOptions,
): string => {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//OrgDown//OrgDown//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(options.name)}`,
    ...timeZoneLines(options.timeZone, options.stamp),
    ...events.flatMap((event) => eventLines(event, options)),
    'END:VCALENDAR',
    '',
  ];

  return lines.flatMap(foldIcsLine).join('\r\n');
};
