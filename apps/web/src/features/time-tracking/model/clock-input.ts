/**
 * A moment, in the shape an `<input type="datetime-local">` reads and writes
 * (`F-TPM-007` AC2.1).
 *
 * The control is the platform's own, which is the point: a hand-written picker
 * would be a second date interface in an application that already has the
 * calendar's. What it needs is a conversion, and the conversion is worth writing
 * down because the two sides disagree about almost everything: the input works
 * in **local** time with no zone, and it wants `YYYY-MM-DDTHH:MM` with no
 * seconds, while a `Date` is an instant.
 */

/** Two digits, as the input spells them. */
const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * A moment as the value of a `datetime-local` input.
 *
 * @param at - The moment, in local time.
 * @returns `YYYY-MM-DDTHH:MM`.
 */
export const toDateTimeInput = (at: Date): string =>
  `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;

/**
 * The middle of an interval, which is what a split opens with.
 *
 * A guess, and said out loud as one: the app knows *that* one sitting covered two
 * things only because the user said so, and it has no idea where the break was.
 * The middle of the hour is the least wrong place to start typing, rounded to
 * the minute because a `datetime-local` cannot say half of one.
 *
 * @param start - When the interval began.
 * @param end - When it ended.
 * @returns The moment halfway between them.
 */
export const middleOfInterval = (start: Date, end: Date): Date =>
  new Date(Math.round((start.getTime() + end.getTime()) / 2 / 60_000) * 60_000);

/**
 * The moment a `datetime-local` value names.
 *
 * An empty or half-typed value is not a moment: the caller is told so rather
 * than being handed the epoch, because a clock corrected to 1970 is worse than
 * a clock left alone.
 *
 * @param value - The input's value.
 * @returns The moment, or `null` when the value is not one.
 */
export const fromDateTimeInput = (value: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/u.exec(value);
  if (match === null) {
    return null;
  }
  const [, year, month, day, hour, minute] = match;
  const at = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
  );
  return Number.isNaN(at.getTime()) ? null : at;
};

/**
 * Whether an interval's two ends make sense together.
 *
 * A negative interval is a correction that has been half made — the end was
 * moved before the start — and writing it would put a line in the file that no
 * reader can add up.
 *
 * @param start - The interval's start.
 * @param end - The interval's end.
 * @returns `true` when the end is at or after the start.
 */
export const isOrderedInterval = (start: Date, end: Date): boolean =>
  end.getTime() >= start.getTime();

/** How long a guessed interval is when there is nothing to measure from. */
const GUESSED_MINUTES = 60;

/** One interval's two ends, as `datetime-local` values. */
export interface IntervalDraft {
  readonly start: string;
  readonly end: string;
}

/**
 * What a "补一条" form opens with (`ADR-0147`).
 *
 * The form exists for the interval somebody forgot to record, and a form that
 * opens on two empty fields would make them work out both ends from nothing. So
 * it guesses, and the guess follows what the file already says:
 *
 * * the interval starts where the **last recorded one ended** — work on a task
 *   continues where it stopped — or an hour before the end when there is none;
 * * it ends **now**, or at the start of a clock that is **still running on this
 *   task**: that clock is already covering the time from its start onwards, and
 *   an interval that reached over it would be counted twice.
 *
 * Everything here is editable, which is what makes guessing allowed at all.
 *
 * @param options - The task's intervals, the running clock (when it is this
 *   task's), and the current moment.
 * @returns The two values the inputs open with.
 */
export const newIntervalDraft = (options: {
  readonly intervals: readonly { readonly endedAt: Date | null }[];
  readonly runningSince: Date | null;
  readonly now: Date;
}): IntervalDraft => {
  const { intervals, runningSince, now } = options;
  /*
   * Both ends are rounded the way the input reads — a value with seconds would
   * come back as a different string, and the field would look edited when nobody
   * touched it.
   */
  const round = (at: Date): Date => fromDateTimeInput(toDateTimeInput(at)) ?? at;
  const end = round(runningSince ?? now);

  const lastEnd = intervals
    .map((interval) => interval.endedAt)
    .filter((at): at is Date => at !== null)
    .reduce<Date | null>((latest, at) => (latest === null || at > latest ? at : latest), null);

  const before = new Date(end.getTime() - GUESSED_MINUTES * 60_000);
  const start = round(lastEnd !== null && lastEnd.getTime() < end.getTime() ? lastEnd : before);

  return { start: toDateTimeInput(start), end: toDateTimeInput(end) };
};
