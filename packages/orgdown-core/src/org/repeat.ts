/**
 * Repeating tasks (`F-TPM-005`).
 *
 * A repeater inside a planning timestamp — `DEADLINE: <2026-09-20 Sun +1w>` —
 * says the task comes back: water the plants every week, review the numbers
 * every month. Org and Microsoft To Do both do the same thing when such a task
 * is finished: the date moves to the next occurrence instead of the task
 * disappearing into "done" forever.
 *
 * Only the day moves. The repeater, the time of day, the weekday name and the
 * rest of the line are left byte for byte, because the user wrote them.
 */

/** A repeater: `+1w`, `++1m`, `.+2d`. */
const REPEATER = /^(\+\+?|\.\+)(\d+)([dwmy])$/;

/** The first day inside a timestamp. */
const DAY_IN_TIMESTAMP = /\d{4}-\d{2}-\d{2}/;

/** A timestamp, with or without its brackets. */
const TIMESTAMP = /<[^>]*>|\[[^\]]*\]/g;

/** Formats a local date as `YYYY-MM-DD`. */
const formatDay = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Parses `YYYY-MM-DD` into its parts, or `null`. */
const partsOf = (day: string): { readonly year: number; readonly month: number; readonly date: number } | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  return match === null
    ? null
    : { year: Number(match[1]), month: Number(match[2]) - 1, date: Number(match[3]) };
};

/**
 * Adds a whole number of months or years, keeping the day where it exists.
 *
 * The 31st of January plus one month is the last day of February, not the 3rd
 * of March: clamping is what a person means by "the same day next month".
 */
const addMonths = (year: number, month: number, date: number, months: number): string => {
  const shifted = new Date(year, month + months, 1);
  const lastDay = new Date(shifted.getFullYear(), shifted.getMonth() + 1, 0).getDate();
  return formatDay(new Date(shifted.getFullYear(), shifted.getMonth(), Math.min(date, lastDay)));
};

/**
 * Moves a day by one interval.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param count - How many intervals.
 * @param unit - `d`, `w`, `m` or `y`.
 * @returns The new day, or `null` when the input is unusable.
 */
export const advanceDay = (day: string, count: number, unit: string): string | null => {
  const parts = partsOf(day);
  if (parts === null) {
    return null;
  }

  switch (unit) {
    case 'd':
      return formatDay(new Date(parts.year, parts.month, parts.date + count));
    case 'w':
      return formatDay(new Date(parts.year, parts.month, parts.date + count * 7));
    case 'm':
      return addMonths(parts.year, parts.month, parts.date, count);
    case 'y':
      return addMonths(parts.year, parts.month, parts.date, count * 12);
    default:
      return null;
  }
};

/** Bound on how far a late task is chased forward, so a broken repeater cannot loop. */
const MAX_CATCH_UP_STEPS = 500;

/**
 * Works out when a repeating date comes round next.
 *
 * Org has three flavours, and the difference is what "next" is counted from:
 *
 * * `+1w` — the written date, so a task left for three weeks still lands on the
 *   weekly rhythm rather than drifting a week each time it is late.
 * * `++1w` — today, because the user said "every week from now on".
 * * `.+1w` — today as well; Org keeps the missed occurrences in the past, and
 *   this package does not track completion history, so the two agree here.
 *
 * @param day - The day written in the timestamp.
 * @param repeater - The repeater, e.g. `+1w`.
 * @param today - Local day, `YYYY-MM-DD`, that "next" is measured against.
 * @returns The next day, or `null` when the repeater is unusable.
 */
export const nextOccurrence = (
  day: string,
  repeater: string,
  today: string,
): string | null => {
  const match = REPEATER.exec(repeater);
  if (match === null) {
    return null;
  }
  const count = Number(match[2]);
  if (count <= 0) {
    return null;
  }

  const fromToday = match[1] !== '+';
  if (fromToday) {
    return advanceDay(today, count, match[3] as string);
  }

  // From the written date, forward until it is in the future.
  let candidate = advanceDay(day, count, match[3] as string);
  for (let step = 0; candidate !== null && candidate <= today && step < MAX_CATCH_UP_STEPS; step += 1) {
    candidate = advanceDay(candidate, count, match[3] as string);
  }
  return candidate;
};

/**
 * Moves a task's repeating dates on, leaving everything else alone.
 *
 * @param content - Whole block.
 * @param lineIndex - Line of the task's headline.
 * @param today - Local day, `YYYY-MM-DD`.
 * @returns The new content, unchanged when nothing repeats.
 */
export const rescheduleTask = (content: string, lineIndex: number, today: string): string => {
  const lines = content.split('\n');
  const planningLine = lineIndex + 1;
  const line = lines[planningLine];
  if (line === undefined) {
    return content;
  }

  const rewritten = line.replace(TIMESTAMP, (timestamp) => {
    const repeater = /(\+\+?|\.\+)\d+[dwmy]/.exec(timestamp)?.[0];
    const day = DAY_IN_TIMESTAMP.exec(timestamp)?.[0];
    if (repeater === undefined || day === undefined) {
      return timestamp;
    }
    const next = nextOccurrence(day, repeater, today);
    // Only the day inside this timestamp changes; its time, weekday and
    // repeater are the user's words.
    return next === null ? timestamp : timestamp.replace(day, next);
  });

  if (rewritten === line) {
    return content;
  }
  lines[planningLine] = rewritten;
  return lines.join('\n');
};
