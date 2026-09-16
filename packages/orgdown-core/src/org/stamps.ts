/**
 * Timestamps that carry a time (`F-OI-006`, `ADR-0028`).
 *
 * Org writes a moment in brackets, in two flavours:
 *
 * ```org
 * <2026-09-14 Mon 09:30>            ; active: the agenda finds it
 * [2026-09-14 Mon 09:30]            ; inactive: a note about a moment
 * <2026-09-14 Mon 09:30-10:30>      ; a range: this is when it happens
 * <2026-09-14 Mon 09:30 +1w>        ; with a repeater
 * ```
 *
 * The clock reader (`org/clock.ts`) answers "how long did this take"; this one
 * answers "when was this meant to happen", which is the other half of a
 * calendar: a `SCHEDULED:` line says *which day*, and a stamp inside the text
 * can say *which hour*. Both are read from the file, and neither is stored.
 *
 * A repeater and a warning period are ignored here rather than guessed at: the
 * calendar draws the day the user wrote down, and `org/repeat.ts` is where the
 * next occurrence is computed when a task is finished.
 */

/** One timestamp, as much of it as the file states. */
export interface OrgStamp {
  /** Zero-based line the timestamp was written on. */
  readonly lineIndex: number;
  /** Zero-based column the stamp starts at, for reading what follows it. */
  readonly column: number;
  /** Local day it names, `YYYY-MM-DD`. */
  readonly day: string;
  /** Minutes after local midnight, or `null` when it names no time. */
  readonly startMinutes: number | null;
  /** Minutes after midnight the range ends, or `null` when it is a moment. */
  readonly endMinutes: number | null;
  /** Whether it was written `<…>` (active) rather than `[…]` (inactive). */
  readonly active: boolean;
  /** What was written, brackets included. */
  readonly raw: string;
}

/** Brackets around a stamp, in either style, without nesting. */
const STAMP = /[<[][^<>[\]]*[>\]]/g;

/** The inside of a stamp: the day, a weekday, and the times it may name. */
const STAMP_BODY =
  /^(\d{4})-(\d{2})-(\d{2})(?:\s+[A-Za-z]{3,9})?(?:\s+(\d{1,2}):(\d{2})(?:\s*--?\s*(\d{1,2}):(\d{2}))?)?/;

/** Minutes after midnight for a `HH:MM`, or `null` when it is not a time. */
const minutesOf = (hour: string | undefined, minute: string | undefined): number | null => {
  if (hour === undefined || minute === undefined) {
    return null;
  }
  const hours = Number(hour);
  const minutes = Number(minute);
  if (hours > 23 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
};

/**
 * Reads every timestamp in a block of text.
 *
 * The lines are kept because a caller usually wants to know *what* the moment
 * belongs to: the heading above it is the appointment's name, and a clock line
 * is a record rather than a plan.
 *
 * @param content - Whole document, entry or note body.
 * @returns The timestamps, in the order they appear.
 */
export const readStamps = (content: string): readonly OrgStamp[] => {
  const stamps: OrgStamp[] = [];

  content.split('\n').forEach((line, lineIndex) => {
    for (const match of line.matchAll(STAMP)) {
      const raw = match[0];
      const body = STAMP_BODY.exec(raw.slice(1, -1));
      if (body === null) {
        continue;
      }

      const [, year, month, day, startHour, startMinute, endHour, endMinute] = body;
      stamps.push({
        lineIndex,
        column: match.index ?? 0,
        day: `${year}-${month}-${day}`,
        startMinutes: minutesOf(startHour, startMinute),
        endMinutes: minutesOf(endHour, endMinute),
        active: raw.startsWith('<'),
        raw,
      });
    }
  });

  return stamps;
};

/**
 * Reads the timestamps that name a time of day, which is what a calendar draws.
 * @param content - Whole document, entry or note body.
 * @returns The timed stamps, in the order they appear.
 */
export const readTimedStamps = (content: string): readonly OrgStamp[] =>
  readStamps(content).filter((stamp) => stamp.startMinutes !== null);

/** The weekday names Org writes after a date. */
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * Writes a timestamp the way Org writes one.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @param startMinutes - Minutes after midnight it starts, or `null` for a
 *   whole-day timestamp.
 * @param endMinutes - Minutes after midnight it ends, or `null` for a moment.
 * @returns The stamp including its brackets.
 */
export const formatStamp = (
  day: string,
  startMinutes: number | null,
  endMinutes: number | null = null,
): string => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year as number, (month as number) - 1, date as number);
  const weekday = Number.isNaN(at.getTime()) ? '' : (WEEKDAY_SHORT[at.getDay()] ?? '');

  if (startMinutes === null) {
    return `<${day} ${weekday}>`;
  }

  const clock = (minutes: number): string =>
    `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
  const range = endMinutes === null ? '' : `-${clock(endMinutes)}`;
  return `<${day} ${weekday} ${clock(startMinutes)}${range}>`;
};

/**
 * Moves one timestamp in place (`F-OI-006`).
 *
 * A calendar draws moments that live in the text, so dragging one is an edit to
 * the line it was written on — the day, the times, or both — with every other
 * byte of the document left alone. The stamp is found by where it *is* (line and
 * column) rather than by what it says, because what it says is what is changing,
 * and two stamps on one line are told apart by their position.
 *
 * @param content - Whole document, entry or note body.
 * @param target - Line and column of the stamp to move.
 * @param next - Its new day, start and end.
 * @returns The new content, unchanged when that stamp is not there.
 */
export const rewriteStamp = (
  content: string,
  target: { readonly lineIndex: number; readonly column: number },
  next: {
    readonly day: string;
    readonly startMinutes: number | null;
    readonly endMinutes: number | null;
  },
): string => {
  const lines = content.split('\n');
  const line = lines[target.lineIndex];
  if (line === undefined) {
    return content;
  }

  const found = readStamps(content).find(
    (stamp) => stamp.lineIndex === target.lineIndex && stamp.column === target.column,
  );
  if (found === undefined) {
    return content;
  }

  const replacement = formatStamp(next.day, next.startMinutes, next.endMinutes);
  lines[target.lineIndex] =
    line.slice(0, found.column) + replacement + line.slice(found.column + found.raw.length);
  return lines.join('\n');
};
