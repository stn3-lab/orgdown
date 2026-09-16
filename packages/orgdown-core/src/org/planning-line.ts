/**
 * The planning line, as a line (`F-TPM-001`, `ADR-0029`).
 *
 * Org keeps a task's dates on one line under its heading:
 *
 * ```org
 * * TODO Write the report
 *   SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon> CLOSED: [2026-09-21 Mon 18:04]
 * ```
 *
 * Two modules write into it — the date picker (`planning.ts`, which knows which
 * heading a task belongs to) and the state change (`tasks.ts`, which stamps
 * `CLOSED:` when a task is finished) — and they must not each have their own
 * idea of what the line looks like. The vocabulary they share lives here: what
 * the entries are called, how a date is written, and the one function that
 * replaces, adds or removes an entry without touching its neighbours.
 *
 * Nothing here parses a document or knows what a task is. That is deliberate:
 * the callers above it disagree about those things, and this file is where they
 * have to agree.
 */

/** Which of the dates a planning line can carry is being written. */
export type PlanningKind = 'scheduled' | 'deadline';

/** The weekday names Org writes after a date. */
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Writes a date the way Org writes one: `<2026-09-21 Mon>`, weekday and all.
 *
 * The weekday is included because Emacs includes it and writes it again on every
 * edit; a file whose dates our writer produced and Emacs' differ in shape would
 * make a diff out of nothing.
 *
 * @param day - Local day, `YYYY-MM-DD`.
 * @param repeater - Repeater to keep inside the timestamp, e.g. `+1w`.
 * @returns The timestamp including its brackets.
 */
export const formatPlanningStamp = (day: string, repeater: string | null = null): string => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year as number, (month as number) - 1, date as number);
  const weekday = Number.isNaN(at.getTime()) ? '' : (WEEKDAY_SHORT[at.getDay()] ?? '');
  const suffix = repeater === null ? '' : ` ${repeater}`;
  return `<${day} ${weekday}${suffix}>`;
};

/** A line that carries planning information at all. */
export const IS_PLANNING_LINE = /^\s*(SCHEDULED|DEADLINE|CLOSED):/i;

/** The keyword each kind is written with. */
export const KEYWORD_OF: Readonly<Record<PlanningKind, string>> = {
  scheduled: 'SCHEDULED',
  deadline: 'DEADLINE',
};

/**
 * Replaces, adds or removes one entry on a planning line.
 *
 * The line is edited rather than rebuilt: indentation, the other entries, their
 * repeaters, the spacing between them and anything Org wrote that this module
 * has no name for all come back untouched. A line whose last entry just left is
 * `null` — an empty `SCHEDULED:` line would be a third state Org does not have.
 *
 * @param line - The planning line as written, or `null` when there is none.
 * @param keyword - `SCHEDULED`, `DEADLINE` or `CLOSED`.
 * @param value - The stamp to write, brackets included, or `null` to remove it.
 * @returns The new line, or `null` when nothing is left on it.
 */
export const setPlanningValue = (
  line: string | null,
  keyword: string,
  value: string | null,
): string | null => {
  const current = line ?? '';
  const indent = /^[ \t]*/.exec(current)?.[0] ?? '';
  const body = current.trim();

  if (value === null) {
    if (!IS_PLANNING_LINE.test(body)) {
      return line;
    }
    const without = body
      .replace(new RegExp(`\\s*\\b${keyword}:\\s*(<[^>]*>|\\[[^\\]]*\\])`, 'i'), '')
      .trim();
    return without === '' ? null : `${indent}${without}`;
  }

  const entry = new RegExp(`(\\b${keyword}:\\s*)(<[^>]*>|\\[[^\\]]*\\])`, 'i');
  if (!IS_PLANNING_LINE.test(body)) {
    return `${indent}${body === '' ? '' : `${body} `}${keyword}: ${value}`;
  }
  return entry.test(body)
    ? `${indent}${body.replace(entry, `$1${value}`)}`
    : `${indent}${body} ${keyword}: ${value}`;
};
