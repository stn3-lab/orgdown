/**
 * Clock lines: Org's own record of time spent (`F-TPM-007`, `ADR-0028`).
 *
 * A task carries a `:LOGBOOK:` drawer and each interval is one line in it:
 *
 * ```org
 * * TODO Write the report
 *   DEADLINE: <2026-09-20 Sun>
 *   :LOGBOOK:
 *   CLOCK: [2026-09-14 Mon 09:30]--[2026-09-14 Mon 10:45] => 1:15
 *   :END:
 * ```
 *
 * A clock that is **still running** has no end — `CLOCK: [2026-09-14 Mon 09:30]`
 * — which is how Emacs writes one too, and why "the clock is running" is a fact
 * about the file rather than a state this application keeps.
 *
 * Two decisions from `ADR-0028` shape everything here:
 *
 * * **A duration is derived, never stored as the truth.** The `=> H:MM` at the
 *   end of the line is what Org writes for people and for other tools, and it is
 *   rewritten whenever we write the line; the two timestamps are the interval, so
 *   a file where the two disagree is read by its timestamps.
 * * **A clock left running is asked about, not silently closed.** Emacs retrieves
 *   an incomplete clock after a restart and prompts about it ("Resolving idle
 *   time"); this module hands the caller the edits such an answer can be — close
 *   it at a chosen moment, throw it away — and takes no position on which one the
 *   user meant.
 *
 * Everything here is a pure function over text: no clock is stored anywhere
 * else, and deleting this module would leave files that still read as Org.
 */

import { CHECKBOX_LINE_PATTERN } from './edit.ts';
import { parseOrgDocument } from './document.ts';
import { drawerNameOf, isDrawerEnd } from './drawers.ts';

/** One `CLOCK:` line, and the interval it describes. */
export interface OrgClockInterval {
  /** Zero-based line of the `CLOCK:` line. */
  readonly lineIndex: number;
  /** Start as written, without the brackets: `2026-09-14 Mon 09:30`. */
  readonly start: string;
  /** End as written, or `null` while the clock is running. */
  readonly end: string | null;
  /** Start as a moment in local time. */
  readonly startedAt: Date;
  /** End as a moment in local time, or `null` while it runs. */
  readonly endedAt: Date | null;
  /**
   * Minutes between the two.
   *
   * While the clock runs this is measured against `now` — the reader's clock, or
   * the one the caller passed — so a running total can be shown without writing
   * anything.
   */
  readonly minutes: number;
  /** Whether the line has no end yet. */
  readonly running: boolean;
  /**
   * The duration Org wrote after `=>`, when the line carries one.
   *
   * Kept only so a caller can tell a hand-edited file from one Org wrote; it is
   * never the answer for {@link OrgClockInterval.minutes}.
   */
  readonly writtenDuration: string | null;
}

/** A half-open range of lines: `from` included, `to` excluded. */
export interface ClockRange {
  readonly from: number;
  readonly to: number;
}

/** One timestamp including its brackets, in either style Org writes. */
const STAMP = '([<[][^>\\]]*[>\\]])';

/**
 * A whole `CLOCK:` line: the start, an optional end, an optional duration.
 *
 * Built from {@link STAMP} rather than written out twice so the two ends cannot
 * drift apart — a clock line whose halves were read by different rules would be
 * exactly the kind of half-parsed line this module refuses to guess at.
 */
const CLOCK_LINE = new RegExp(
  `^\\s*CLOCK:\\s*${STAMP}(?:\\s*--\\s*${STAMP})?(?:\\s*=>\\s*(\\S+))?\\s*$`,
);

/** The parts of a timestamp Org writes: the day, the weekday and the time. */
const STAMP_PARTS =
  /^[<[]\s*(\d{4})-(\d{2})-(\d{2})(?:\s+[A-Za-z]{3,9})?(?:\s+(\d{1,2}):(\d{2}))?\s*[>\]]$/;

/** The weekday names Org writes, indexed the way `Date.getDay` is. */
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * Writes a timestamp the way Org writes a clock's.
 *
 * The weekday is included because Emacs includes it, and a file edited from both
 * sides should not vary by editor. The brackets are inactive ones, which is what
 * Org puts in a `CLOCK:` line.
 *
 * @param at - The moment.
 * @returns The timestamp including its brackets, e.g. `[2026-09-14 Mon 09:30]`.
 */
export const formatClockStamp = (at: Date): string =>
  `[${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${
    WEEKDAY_SHORT[at.getDay()] ?? ''
  } ${pad(at.getHours())}:${pad(at.getMinutes())}]`;

/**
 * Reads a timestamp as a moment in local time.
 *
 * A stamp with no time of day is not an interval this module can measure, so it
 * is refused rather than read as midnight: a total that quietly invented a time
 * would be wrong in a way nobody could see.
 *
 * @param raw - Timestamp including its brackets.
 * @returns The moment, or `null` when it names no time.
 */
export const parseClockStamp = (raw: string): Date | null => {
  const parts = STAMP_PARTS.exec(raw.trim());
  if (parts === null || parts[4] === undefined || parts[5] === undefined) {
    return null;
  }

  const [, year, month, day, hour, minute] = parts;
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
 * Whole minutes, and never more of them than have passed.
 *
 * A clock is a record of time spent, so 20 seconds is `0:00` rather than the
 * minute a rounding would claim: the file should not say the user worked longer
 * than they did, and a timer that reads `0:01` on its first second is a timer
 * nobody trusts.
 */
const minutesBetween = (from: Date, to: Date): number =>
  Math.max(0, Math.floor((to.getTime() - from.getTime()) / 60_000));

/**
 * Writes a duration the way Org writes one: `H:MM`, hours not wrapped at 24.
 * @param minutes - Duration in minutes; negative counts as none.
 * @returns The duration, e.g. `1:15` or `26:00`.
 */
export const formatClockDuration = (minutes: number): string => {
  const total = Math.max(0, Math.floor(minutes));
  return `${Math.floor(total / 60)}:${pad(total % 60)}`;
};

/**
 * Reads a duration Org wrote, for comparing it with the timestamps.
 * @param raw - The text after `=>`.
 * @returns Minutes, or `null` when it is not a duration.
 */
export const readWrittenDuration = (raw: string): number | null => {
  const match = /^(\d+):(\d{1,2})$/.exec(raw.trim());
  if (match === null) {
    return null;
  }
  const [, hours, minutes] = match;
  const rest = Number(minutes);
  return rest > 59 ? null : Number(hours) * 60 + rest;
};

/** The indentation before a line: what a nested drawer has to line up with. */
const indentOf = (line: string): string => /^[ \t]*/.exec(line)?.[0] ?? '';

/** The width of that indentation, with a tab counting as one level. */
const indentWidth = (line: string): number => indentOf(line).replace(/\t/g, '  ').length;

/** A blank line, which is what an emptied drawer is left holding. */
const isBlank = (line: string): boolean => line.trim() === '';

/**
 * The lines that belong to one task, its own logbook included.
 *
 * A task owns what is written under it up to the next *task* of its own: a
 * heading owns its planning line, its drawers and its steps up to the next
 * heading whatever its level, and a list item owns its continuation lines up to
 * its next sibling. Two consequences are worth stating because they are
 * deliberate: a clock on a **step** counts towards the task the step belongs to,
 * while a clock under a **child heading** belongs to that child — a step is part
 * of its task (`F-TPM-001`), and a child heading is a task of its own. Org's
 * subtree sum is a third number, and a caller that wants it can add the children
 * up itself.
 *
 * @param content - Whole document or entry.
 * @param lineIndex - Zero-based line of the task.
 * @returns The range; empty when the line is not a task.
 */
export const taskClockRange = (content: string, lineIndex: number): ClockRange => {
  const lines = content.split('\n');
  const line = lines[lineIndex];
  if (line === undefined) {
    return { from: 0, to: 0 };
  }

  const from = lineIndex + 1;
  if (/^\*+\s/.test(line)) {
    const document = parseOrgDocument(content);
    const next = document.headings.find((heading) => heading.line > lineIndex);
    return { from, to: next?.line ?? lines.length };
  }

  const indent = indentWidth(line);
  for (let index = from; index < lines.length; index += 1) {
    const candidate = lines[index] ?? '';
    if (isBlank(candidate) || /^\*+\s/.test(candidate)) {
      // A heading ends the list the item was in; a blank line does not, because
      // Org keeps a blank-separated paragraph inside the item.
      if (/^\*+\s/.test(candidate)) {
        return { from, to: index };
      }
      continue;
    }
    /*
     * A nested checkbox is a *step* of this task, so it stays inside; a sibling
     * item, or prose back at the item's own column, is where the task ends.
     */
    if (CHECKBOX_LINE_PATTERN.test(candidate) && indentWidth(candidate) > indent) {
      continue;
    }
    if (
      CHECKBOX_LINE_PATTERN.test(candidate) ||
      (!drawerNameOf(candidate) &&
        !isDrawerEnd(candidate) &&
        !/^(SCHEDULED|DEADLINE|CLOSED):/i.test(candidate.trim()))
    ) {
      if (indentWidth(candidate) <= indent) {
        return { from, to: index };
      }
    }
  }

  return { from, to: lines.length };
};

/**
 * Reads every clock line in a range of text.
 *
 * @param content - Whole document or entry.
 * @param range - Lines to read; the whole text when omitted.
 * @param options - `now` for a running clock's elapsed time.
 * @returns The intervals, in line order.
 */
export const readClockIntervals = (
  content: string,
  range?: ClockRange,
  options: { readonly now?: Date } = {},
): readonly OrgClockInterval[] => {
  const lines = content.split('\n');
  const from = Math.max(0, range?.from ?? 0);
  const to = Math.min(lines.length, range?.to ?? lines.length);
  const now = options.now ?? new Date();
  const intervals: OrgClockInterval[] = [];

  for (let index = from; index < to; index += 1) {
    const match = CLOCK_LINE.exec(lines[index] ?? '');
    if (match === null) {
      continue;
    }

    const startedAt = parseClockStamp(match[1] as string);
    if (startedAt === null) {
      /*
       * A clock line this reader cannot measure is left exactly as it is: the
       * file is the user's, and a line that half-parses is not ours to rewrite.
       */
      continue;
    }

    const rawEnd = match[2] ?? null;
    const endedAt = rawEnd === null ? null : parseClockStamp(rawEnd);
    const until = endedAt ?? now;

    intervals.push({
      lineIndex: index,
      start: (match[1] as string).slice(1, -1).trim(),
      end: rawEnd === null ? null : rawEnd.slice(1, -1).trim(),
      startedAt,
      endedAt,
      minutes: minutesBetween(startedAt, until),
      running: rawEnd === null,
      writtenDuration: match[3] ?? null,
    });
  }

  return intervals;
};

/**
 * Reads the clocks of one task.
 * @param content - Whole document or entry.
 * @param taskLine - Zero-based line of the task.
 * @param options - `now` for a running clock's elapsed time.
 * @returns The task's own intervals, in line order.
 */
export const taskClockIntervals = (
  content: string,
  taskLine: number,
  options: { readonly now?: Date } = {},
): readonly OrgClockInterval[] =>
  readClockIntervals(content, taskClockRange(content, taskLine), options);

/**
 * The clock a task is running, if any.
 *
 * One task runs at most one clock. A second `CLOCK:` line without an end in the
 * same task is not a second interval, it is the same fact written twice, so the
 * reader answers with the first and the writer refuses to add another.
 *
 * @param content - Whole document or entry.
 * @param taskLine - Zero-based line of the task.
 * @returns The running interval, or `null`.
 */
export const runningClockOf = (content: string, taskLine: number): OrgClockInterval | null =>
  taskClockIntervals(content, taskLine).find((interval) => interval.running) ?? null;

/**
 * The time recorded against one task.
 * @param content - Whole document or entry.
 * @param taskLine - Zero-based line of the task.
 * @param options - `now` for a running clock's elapsed time.
 * @returns Total minutes, `0` when the task has no clock lines.
 */
export const taskClockMinutes = (
  content: string,
  taskLine: number,
  options: { readonly now?: Date } = {},
): number =>
  taskClockIntervals(content, taskLine, options).reduce(
    (total, interval) => total + interval.minutes,
    0,
  );

/**
 * What each headline's whole subtree has recorded — Org's `CLOCKSUM`.
 *
 * `taskClockMinutes` answers "this line", and the tasks list is where that
 * number is read; but a headline's children are headlines **of their own**
 * (`tasks.ts`: "a headline cannot be a step"), so a parent row showing only its
 * own time under-reports the work: a project split into three sub-tasks reads as
 * the hour somebody spent on the parent itself, not as the day the project took.
 * Org has a word for the second number and this is it.
 *
 * Three rules, each the same one used elsewhere:
 *
 * * **A step is its task's time.** Checkbox lines live inside their headline's
 *   range, so they are already counted and are never added again.
 * * **A child headline is a task of its own** — it is summed into its parent
 *   here, exactly as Org sums a subtree, and stays its own number in
 *   {@link taskClockMinutes}.
 * * **A run that has not ended counts to `now`**, like every other reading of a
 *   running clock (`ADR-0028`).
 *
 * The sum is over the document: a heading in another file is not a child, and
 * two files that talk about the same project are two documents, not one tree.
 *
 * @param content - Whole document or entry.
 * @param options - `now` for a running clock's elapsed time.
 * @returns Minutes by headline line, for **every** headline (descendants not on
 *   its own level included), `0` when nothing in the subtree was ever timed.
 */
export const subtreeClockMinutes = (
  content: string,
  options: { readonly now?: Date } = {},
): ReadonlyMap<number, number> => {
  const document = parseOrgDocument(content);
  const lines = content.split('\n');
  const totals = new Map<number, number>();

  /*
   * Each headline owns the lines after it up to the next headline of any level
   * — the same range `taskClockRange` gives it, computed from the parse this
   * function already has instead of parsing once per headline.
   */
  const stack: { readonly line: number; readonly level: number; sum: number }[] = [];
  const close = (): void => {
    const done = stack.pop();
    if (done === undefined) {
      return;
    }
    totals.set(done.line, done.sum);
    const parent = stack.at(-1);
    if (parent !== undefined) {
      parent.sum += done.sum;
    }
  };

  document.headings.forEach((heading, index) => {
    while (stack.length > 0 && (stack.at(-1)?.level ?? 0) >= heading.level) {
      close();
    }

    const to = document.headings[index + 1]?.line ?? lines.length;
    const minutes = readClockIntervals(content, { from: heading.line + 1, to }, options).reduce(
      (total, interval) => total + interval.minutes,
      0,
    );
    stack.push({ line: heading.line, level: heading.level, sum: minutes });
  });

  while (stack.length > 0) {
    close();
  }

  return totals;
};

/** Where a clock line for a task goes, and how it is indented. */
interface LogbookTarget {
  /** Line to insert at: inside an existing drawer, or where a new one starts. */
  readonly at: number;
  /** Indentation every line of the logbook carries. */
  readonly indent: string;
  /** Whether a logbook already holds the insertion point, closed or not. */
  readonly insideLogbook: boolean;
}

/**
 * Finds where a task's clock lines belong.
 *
 * Org puts the logbook directly under the entry — after the planning line and
 * after the properties drawer — at the heading's own column for a heading, and
 * indented one level under a list item. Those are the places Emacs writes one.
 *
 * @param lines - The document's lines.
 * @param taskLine - Zero-based line of the task.
 * @returns Where to write, with which indentation, and which drawer to append to.
 */
const logbookTarget = (lines: readonly string[], taskLine: number): LogbookTarget => {
  const task = lines[taskLine] ?? '';
  const isHeading = /^\*+\s/.test(task);

  /*
   * An existing logbook is appended to rather than duplicated: a second drawer
   * would be two logbooks for one task, and Org would read only one of them.
   */
  let open: { readonly name: string; readonly startLine: number } | null = null;
  for (let index = taskLine + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (open !== null) {
      if (isDrawerEnd(line)) {
        if (open.name.toUpperCase() === 'LOGBOOK') {
          return {
            at: index,
            indent: indentOf(lines[open.startLine] ?? ''),
            insideLogbook: true,
          };
        }
        open = null;
      }
      continue;
    }
    if (/^\*+\s/.test(line)) {
      break;
    }
    if (CHECKBOX_LINE_PATTERN.test(line) && indentWidth(line) <= indentWidth(task) && !isHeading) {
      break;
    }
    const name = drawerNameOf(line);
    if (name !== null) {
      open = { name, startLine: index };
    }
  }

  /*
   * A logbook Emacs left unclosed runs to the end of what we can see, so its
   * line is appended rather than put into a second drawer — the file is
   * malformed, and two logbooks would make it worse.
   */
  if (open !== null && open.name.toUpperCase() === 'LOGBOOK') {
    return {
      at: lines.length,
      indent: indentOf(lines[open.startLine] ?? ''),
      insideLogbook: true,
    };
  }

  const indent = isHeading ? '' : `${indentOf(task)}  `;
  let at = taskLine + 1;
  if (/^\s*(SCHEDULED|DEADLINE|CLOSED):/i.test(lines[at] ?? '')) {
    at += 1;
  }
  if ((lines[at] ?? '').trim().toUpperCase() === ':PROPERTIES:') {
    const end = lines.findIndex((line, index) => index > at && isDrawerEnd(line));
    at = end === -1 ? at : end + 1;
  }

  return { at, indent, insideLogbook: false };
};

/** The `CLOCK:` line for an interval, as Org writes it. */
const clockLineFor = (indent: string, start: Date, end: Date | null): string => {
  const from = formatClockStamp(start);
  if (end === null) {
    return `${indent}CLOCK: ${from}`;
  }
  const minutes = minutesBetween(start, end);
  return `${indent}CLOCK: ${from}--${formatClockStamp(end)} => ${formatClockDuration(minutes)}`;
};

/**
 * Puts one clock line into a task's logbook, writing the drawer if it has none.
 * @param lines - The document's lines.
 * @param taskLine - Zero-based line of the task.
 * @param clock - The `CLOCK:` line, indentation included.
 */
const insertClockLine = (lines: string[], taskLine: number, clock: string): void => {
  const target = logbookTarget(lines, taskLine);
  if (target.insideLogbook) {
    lines.splice(target.at, 0, clock);
    return;
  }

  lines.splice(target.at, 0, `${target.indent}:LOGBOOK:`, clock, `${target.indent}:END:`);
};

/**
 * Starts a clock on a task, writing a logbook if the task has none.
 *
 * Starting a clock that is already running changes nothing: the second start is
 * the same fact as the first, and writing it twice would make the file claim two
 * intervals. Stopping the *other* task's clock is the caller's business — it is
 * a fact about two documents, which no single-file edit can decide.
 *
 * @param content - Whole document or entry.
 * @param taskLine - Zero-based line of the task to clock in on.
 * @param at - When the clock starts.
 * @returns The new content, unchanged when a clock is already running.
 */
export const clockIn = (content: string, taskLine: number, at: Date): string => {
  if (runningClockOf(content, taskLine) !== null) {
    return content;
  }

  const lines = content.split('\n');
  const indent = logbookTarget(lines, taskLine).indent;
  insertClockLine(lines, taskLine, clockLineFor(indent, at, null));
  return lines.join('\n');
};

/**
 * Completes one clock line at a chosen moment.
 *
 * This is the edit an interrupted clock is answered with: Emacs asks what to do
 * with a clock that was left open, and the answers are "it ended then" (this),
 * "it is still running" (no edit at all) and "throw it away" (`discardClock`).
 *
 * @param content - Whole document or entry.
 * @param clockLine - Zero-based line of the `CLOCK:` line.
 * @param end - When the interval ends.
 * @returns The new content, unchanged when the line is not a running clock.
 */
export const closeClockAt = (content: string, clockLine: number, end: Date): string => {
  const lines = content.split('\n');
  const line = lines[clockLine];
  const match = line === undefined ? null : CLOCK_LINE.exec(line);
  if (match === null || match[2] !== undefined) {
    return content;
  }

  const startedAt = parseClockStamp(match[1] as string);
  if (startedAt === null) {
    return content;
  }

  lines[clockLine] = clockLineFor(indentOf(line ?? ''), startedAt, end);
  return lines.join('\n');
};

/**
 * Stops the clock a task is running.
 *
 * The end is written where the start was, with the derived duration after it, so
 * the line reads the way Org writes one. A task with no running clock is left
 * alone rather than given a zero-length interval nobody asked for.
 *
 * @param content - Whole document or entry.
 * @param taskLine - Zero-based line of the task.
 * @param at - When the clock stops.
 * @returns The new content, unchanged when nothing was running.
 */
export const clockOut = (content: string, taskLine: number, at: Date): string => {
  const running = runningClockOf(content, taskLine);
  return running === null ? content : closeClockAt(content, running.lineIndex, at);
};

/**
 * Removes one clock line.
 *
 * A logbook left holding nothing but blank lines is removed with it: the drawer
 * was written to hold the interval, and an empty one is noise in the user's
 * file. Anything else inside the drawer stays, and so does the drawer.
 *
 * @param content - Whole document or entry.
 * @param clockLine - Zero-based line of the `CLOCK:` line.
 * @returns The new content, unchanged when the line is not a clock line.
 */
export const discardClock = (content: string, clockLine: number): string => {
  const lines = content.split('\n');
  if (lines[clockLine] === undefined || !CLOCK_LINE.test(lines[clockLine] ?? '')) {
    return content;
  }

  lines.splice(clockLine, 1);

  /*
   * Which drawer held it? Drawers do not nest, so the nearest opening above the
   * line — with no `:END:` in between — is the one.
   */
  let openedAt = -1;
  for (let index = clockLine - 1; index >= 0; index -= 1) {
    if (isDrawerEnd(lines[index] ?? '') || /^\*+\s/.test(lines[index] ?? '')) {
      break;
    }
    if (drawerNameOf(lines[index] ?? '') !== null) {
      openedAt = index;
      break;
    }
  }

  if (openedAt !== -1 && (lines[openedAt] ?? '').trim().toUpperCase() === ':LOGBOOK:') {
    let closedAt = -1;
    for (let index = openedAt + 1; index < lines.length; index += 1) {
      if (isDrawerEnd(lines[index] ?? '')) {
        closedAt = index;
        break;
      }
    }
    const body = lines.slice(openedAt + 1, closedAt === -1 ? lines.length : closedAt);
    if (closedAt !== -1 && body.every(isBlank)) {
      lines.splice(openedAt, closedAt - openedAt + 1);
    }
  }

  return lines.join('\n');
};

/**
 * Splits one recorded interval into two, where the work actually broke.
 *
 * One sitting is not always one thing: a timer started before a conversation and
 * stopped after it covers two pieces of work, and the honest record is two
 * intervals — otherwise every total below it is attributed to whichever task
 * happened to be on top.
 *
 * The two halves **replace the line where it was**, in that order, which is what
 * keeps a logbook readable: its order is the order the work happened, and the
 * `=> H:MM` of each half is derived from its own two moments. A moment that is
 * not strictly inside the interval is refused rather than written — a half of
 * zero minutes is not a split, it is the same record twice.
 *
 * @param content - Whole document or entry.
 * @param clockLine - Zero-based line of the `CLOCK:` line to split.
 * @param middle - When the first piece of work ended and the second began.
 * @returns The new content, unchanged when the line is not a finished interval
 *   or the moment is not inside it.
 */
export const splitClockInterval = (
  content: string,
  clockLine: number,
  middle: Date,
): string => {
  const lines = content.split('\n');
  const line = lines[clockLine];
  if (line === undefined) {
    return content;
  }

  const interval = readClockIntervals(content).find(
    (candidate) => candidate.lineIndex === clockLine,
  );
  if (interval === undefined || interval.endedAt === null) {
    return content;
  }
  const moment = middle.getTime();
  if (moment <= interval.startedAt.getTime() || moment >= interval.endedAt.getTime()) {
    return content;
  }

  const indent = indentOf(line);
  lines.splice(
    clockLine,
    1,
    clockLineFor(indent, interval.startedAt, middle),
    clockLineFor(indent, middle, interval.endedAt),
  );
  return lines.join('\n');
};

/**
 * Writes an interval by hand: a new clock line, or a correction to an existing
 * one (`F-TPM-007` US-TPM-007.2).
 *
 * A correction keeps the line where it is, because the order of a logbook is the
 * order the work happened; the two moments are what the duration is derived
 * from, and the `=> H:MM` is rewritten from them either way.
 *
 * @param content - Whole document or entry.
 * @param taskLine - Zero-based line of the task, used when adding.
 * @param clockLine - Line of the interval to correct, or `null` to add one.
 * @param start - When the interval starts.
 * @param end - When it ends.
 * @returns The new content, unchanged when an edit names no clock line.
 */
export const writeClockInterval = (
  content: string,
  taskLine: number,
  clockLine: number | null,
  start: Date,
  end: Date,
): string => {
  const lines = content.split('\n');

  if (clockLine !== null) {
    const line = lines[clockLine];
    if (line === undefined || !CLOCK_LINE.test(line)) {
      return content;
    }
    lines[clockLine] = clockLineFor(indentOf(line), start, end);
    return lines.join('\n');
  }

  const indent = logbookTarget(lines, taskLine).indent;
  insertClockLine(lines, taskLine, clockLineFor(indent, start, end));
  return lines.join('\n');
};
