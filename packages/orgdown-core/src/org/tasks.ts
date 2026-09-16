/**
 * Tasks as a view over content (`F-TPM-001`).
 *
 * `F-TPM-CORE` is explicit that task management is "a dynamic data pivot over
 * the user's existing content" and that every task originates in a content
 * block. So a task is not an entity with its own storage: it is a line somebody
 * wrote, found again. Removing this module would delete a view, not data.
 *
 * Org has two ways to write one, and both are in use:
 *
 * ```org
 * * TODO [#A] Write the report
 *   DEADLINE: <2026-09-20 Sun +1w>
 *   - [ ] collect the numbers
 * ```
 *
 * The headline is the task; the checkbox is a smaller one that belongs to it,
 * which is why a checkbox inherits the priority and dates of the heading it
 * sits under rather than pretending to have none.
 */

import { formatClockStamp } from './clock.ts';
import { CHECKBOX_LINE_PATTERN, setCheckboxStateOnLine } from './edit.ts';
import { IS_PLANNING_LINE, setPlanningValue } from './planning-line.ts';
import { analyzeHeading, type OrgHeadingFacts, type OrgPriority } from './inline.ts';
import {
  isParkedKeyword,
  keywordForState,
  readTodoKeywords,
  stateOfKeyword,
  type TodoKeywordSet,
} from './keywords.ts';

/**
 * A planning timestamp, as far as a task list needs it.
 *
 * The repeater is kept because it changes what the date means: "due Friday,
 * every Friday" is a different commitment from "due Friday".
 */
export interface TaskPlanning {
  /** Local day the timestamp names, `YYYY-MM-DD`. */
  readonly day: string;
  /** Repeater written inside it, e.g. `+1w`; `null` when there is none. */
  readonly repeater: string | null;
}

/** Which of Org's two shapes a task was written in. */
export type TaskKind = 'checkbox' | 'headline';

/**
 * Where a task is in its life (`F-TPM-003`).
 *
 * The three states a board has columns for. `'doing'` is the middle one: a
 * checkbox with some of its steps done (`[-]`), or a headline whose keyword is
 * the document's second open one (`DOING` after `TODO`). Both spellings come
 * from Org rather than from OrgDown.
 */
export type TaskState = 'open' | 'doing' | 'done';

/** A task found in a block of content. */
export interface OrgTask {
  /** Task text: the headline without its keyword, or the checkbox's words. */
  readonly text: string;
  /** Whether the task is finished. */
  readonly done: boolean;
  /** Whether the box carries the partial `[-]` state. */
  readonly partial: boolean;
  /** Which of the three states it is in. */
  readonly state: TaskState;
  /**
   * The headline's keyword, or `null` for a checkbox.
   *
   * Kept so a caller can name the state the task is in without re-reading the
   * line, and so a board column can say "DOING" where the document does.
   */
  readonly keyword: string | null;
  /**
   * Zero-based line index within the content.
   *
   * Kept so a caller can toggle the task without searching the text again.
   */
  readonly lineIndex: number;
  /** The shape it was written in, which decides how it is toggled. */
  readonly kind: TaskKind;
  /** Priority cookie, inherited from the enclosing heading for a checkbox. */
  readonly priority: OrgPriority | null;
  /** `SCHEDULED:` date, inherited the same way. */
  readonly scheduled: TaskPlanning | null;
  /** `DEADLINE:` date, inherited the same way. */
  readonly deadline: TaskPlanning | null;
  /**
   * When it was finished, or `null`.
   *
   * Never inherited: a checkbox that is ticked is not the moment the heading
   * around it was finished, and Org stamps `CLOSED:` on headlines only.
   */
  readonly closed: TaskClosed | null;
  /**
   * Whether the document declared this task's state as one that is **not a next
   * action** (`WAITING`, `SOMEDAY`, a word of the user's own).
   *
   * A checkbox is never parked: it has no keyword to carry the state, and
   * guessing one from its neighbours would put a state in the file that nobody
   * wrote. See `parkedKeywords`.
   */
  readonly parked: boolean;
  /**
   * Line of the task this one is a **step** of, or `null` when it is a task.
   *
   * Org writes a step as a checkbox indented under another checkbox, which is
   * how Microsoft To Do writes one too (its "steps"). The parent is the nearest
   * ancestor at a shallower indent — a list of lines, not a tree, because that
   * is what the file is.
   */
  readonly parentLineIndex: number | null;
}

/** A planning entry: `SCHEDULED: <2026-09-20 Sun>`, and its two siblings. */
const PLANNING_ENTRY = /\b(SCHEDULED|DEADLINE|CLOSED):\s*(<[^>]*>|\[[^\]]*\])/gi;

/** The day inside a timestamp. */
const TIMESTAMP_DAY = /(\d{4})-(\d{2})-(\d{2})/;

/** A repeater inside a timestamp: `+1w`, `++1m`, `.+2d`. */
const TIMESTAMP_REPEATER = /\s(\+\+?|\.\+)(\d+)([dwmy])\b/;

/**
 * Reads the day and repeater out of a timestamp.
 * @param raw - Timestamp including its brackets.
 * @returns The planning date, or `null` when it names no day.
 */
const toPlanning = (raw: string): TaskPlanning | null => {
  const day = TIMESTAMP_DAY.exec(raw);
  if (day === null) {
    return null;
  }
  const repeater = TIMESTAMP_REPEATER.exec(raw);
  return {
    day: `${day[1]}-${day[2]}-${day[3]}`,
    repeater: repeater === null ? null : `${repeater[1]}${repeater[2]}${repeater[3]}`,
  };
};

/**
 * When a task was finished (`F-TPM-001` AC4).
 *
 * Written by this product when a task is completed, and by Emacs when somebody
 * presses a chord there, so it is read rather than assumed: a task list that
 * could not say when something was finished would be the one place the file is
 * richer than the interface.
 */
export interface TaskClosed {
  /** Local day it was finished, `YYYY-MM-DD`. */
  readonly day: string;
  /** Local time `HH:MM`, or `null` when the file records only the day. */
  readonly time: string | null;
}

/** What a planning line says, whichever of the three entries it holds. */
export interface TaskPlanningLine {
  readonly scheduled: TaskPlanning | null;
  readonly deadline: TaskPlanning | null;
  readonly closed: TaskClosed | null;
}

/** The clock time inside a stamp, when it has one. */
const STAMP_TIME = /(\d{1,2}):(\d{2})/;

/**
 * Reads a `CLOSED:` entry.
 * @param raw - The timestamp, brackets included.
 * @returns The day and time it names, or `null` when it names no day.
 */
const toClosed = (raw: string): TaskClosed | null => {
  const day = TIMESTAMP_DAY.exec(raw);
  if (day === null) {
    return null;
  }
  const time = STAMP_TIME.exec(raw);
  return {
    day: `${day[1]}-${day[2]}-${day[3]}`,
    time: time === null ? null : `${String(Number(time[1])).padStart(2, '0')}:${time[2]}`,
  };
};

/**
 * Reads a planning line.
 *
 * A line can carry more than one entry — `SCHEDULED: <…> DEADLINE: <…>` — and
 * the corpus includes repeaters, ranges, inactive timestamps and no space after
 * the colon, so the entries are scanned rather than matched as one shape.
 *
 * @param line - The line under a heading, or anything else.
 * @returns The dates it names, absent when it names none.
 */
export const parsePlanningLine = (line: string): TaskPlanningLine => {
  let scheduled: TaskPlanning | null = null;
  let deadline: TaskPlanning | null = null;
  let closed: TaskClosed | null = null;

  for (const match of line.matchAll(PLANNING_ENTRY)) {
    const keyword = (match[1] as string).toUpperCase();
    const stamp = match[2] as string;
    if (keyword === 'SCHEDULED') {
      scheduled ??= toPlanning(stamp);
    } else if (keyword === 'DEADLINE') {
      deadline ??= toPlanning(stamp);
    } else if (keyword === 'CLOSED') {
      closed ??= toClosed(stamp);
    }
  }

  return { scheduled, deadline, closed };
};

/**
 * Writes or clears the moment a task was finished (`F-TPM-001` AC4).
 *
 * Org keeps `CLOSED:` on the planning line under the heading, next to the dates,
 * and that is where it goes here — created when there is no planning line yet,
 * removed when the task is re-opened, and never written for a checkbox (a box is
 * a step in somebody's text, not a headline that Emacs would stamp).
 *
 * The line is edited rather than rebuilt (`setPlanningValue`), so the dates, their
 * repeaters and the user's spacing come back untouched.
 *
 * @param content - Whole document, entry or note body.
 * @param headingLine - Zero-based line of the heading.
 * @param at - The moment it was finished, or `null` to clear the stamp.
 * @returns The new content, unchanged when there was nothing to do.
 */
const withClosedStamp = (content: string, headingLine: number, at: Date | null): string => {
  const lines = content.split('\n');
  const next = lines[headingLine + 1] ?? '';
  const isPlanning = IS_PLANNING_LINE.test(next);

  // Nothing to remove when the line under the heading is not a planning line.
  if (!isPlanning && at === null) {
    return content;
  }

  const value = at === null ? null : formatClockStamp(at);
  if (!isPlanning) {
    lines.splice(headingLine + 1, 0, `  CLOSED: ${value}`);
    return lines.join('\n');
  }

  const written = setPlanningValue(next, 'CLOSED', value);
  if (written === null) {
    lines.splice(headingLine + 1, 1);
  } else {
    lines[headingLine + 1] = written;
  }
  return lines.join('\n');
};

/** A line that carries planning information, in Org's own keywords. */
const PLANNING_LINE = /^\s*(SCHEDULED|DEADLINE|CLOSED):/i;

/**
 * Reads the planning lines under a heading.
 *
 * Org writes the two dates on one line — `SCHEDULED: <…> DEADLINE: <…>` — and
 * Emacs also writes them on two, one under the other. Both are read here: a
 * deadline that landed on the line after the schedule is still the task's
 * deadline, and missing it would leave the agenda silent about a promise the
 * file states plainly.
 *
 * @param lines - The block's lines.
 * @param lineIndex - Line the heading is on.
 * @returns The dates the heading's planning lines name.
 */
const planningAfter = (lines: readonly string[], lineIndex: number): TaskPlanningLine => {
  let scheduled: TaskPlanning | null = null;
  let deadline: TaskPlanning | null = null;
  let closed: TaskClosed | null = null;

  // A handful of lines, not a scan of the block: planning lines sit directly
  // under the heading, and a `SCHEDULED:` far below it is prose.
  for (let index = lineIndex + 1; index < lines.length && index <= lineIndex + 3; index += 1) {
    const line = lines[index] ?? '';
    if (!PLANNING_LINE.test(line)) {
      break;
    }
    const parsed = parsePlanningLine(line);
    scheduled ??= parsed.scheduled;
    deadline ??= parsed.deadline;
    closed ??= parsed.closed;
  }

  return { scheduled, deadline, closed };
};

/** What an enclosing heading lends to the checkboxes under it. */
interface TaskContext {
  readonly level: number;
  readonly priority: OrgPriority | null;
  readonly scheduled: TaskPlanning | null;
  readonly deadline: TaskPlanning | null;
}

/**
 * Measures how far a line is indented.
 *
 * A tab counts as one level of two spaces, which is what the editor inserts for
 * Tab; mixing tabs and spaces inside one list is rare enough that guessing
 * further would invent structure the user did not write.
 *
 * @param line - Line to measure.
 * @returns Indentation width in characters.
 */
const indentOf = (line: string): number => /^\s*/.exec(line)?.[0].replace(/\t/g, '  ').length ?? 0;

/**
 * Reads the character inside a checkbox as a state.
 *
 * `[-]` is Org's "started": it is what an item with some checked children
 * carries, and what a board's middle column means for a checkbox.
 *
 * @param mark - The character between the brackets.
 * @returns The state it stands for.
 */
const checkboxState = (mark: string): TaskState =>
  mark.toLowerCase() === 'x' ? 'done' : mark === '-' ? 'doing' : 'open';

/** The checkbox character each state is written as. */
const CHECKBOX_STATE_OF: Readonly<Record<TaskState, 'empty' | 'partial' | 'done'>> = {
  open: 'empty',
  doing: 'partial',
  done: 'done',
};

/**
 * Finds every task in a block of content.
 *
 * A headline is a task only when it carries a TODO keyword; without one it is a
 * heading that happens to contain checkboxes, and inventing a task for it would
 * put every line of a document on the list.
 *
 * @param content - Entry content, as stored in the journal.
 * @param keywords - The keywords this document declared; Org's defaults when
 *   it declared none. Read from the same text the tasks come from, so a task is
 *   never counted as open by the reader and written as something else by the
 *   writer.
 * @returns Tasks in line order.
 */
export const extractTasks = (
  content: string,
  keywords: TodoKeywordSet = readTodoKeywords(content),
): readonly OrgTask[] => {
  const lines = content.split('\n');
  const tasks: OrgTask[] = [];
  let enclosing: TaskContext | null = null;
  /** Checkboxes above this line that a deeper line could still belong to. */
  const openCheckboxes: { readonly indent: number; readonly lineIndex: number }[] = [];

  lines.forEach((line, lineIndex) => {
    const heading = analyzeHeading(line, keywords);

    if (heading.isHeading) {
      const planning = planningAfter(lines, lineIndex);
      enclosing = {
        level: heading.level,
        priority: heading.priority,
        scheduled: planning.scheduled,
        deadline: planning.deadline,
      };

      if (heading.keyword !== null) {
        const state = stateOfKeyword(keywords, heading.keyword) ?? 'open';
        tasks.push({
          text: heading.title,
          done: state === 'done',
          partial: false,
          state,
          keyword: heading.keyword,
          lineIndex,
          kind: 'headline',
          priority: heading.priority,
          scheduled: planning.scheduled,
          deadline: planning.deadline,
          closed: planning.closed,
          parked: isParkedKeyword(keywords, heading.keyword),
          // A headline cannot be a step: steps are written as list items under
          // a list item.
          parentLineIndex: null,
        });
      }
      return;
    }

    const match = CHECKBOX_LINE_PATTERN.exec(line);
    if (match === null) {
      return;
    }

    const state = match[2];
    const indent = indentOf(line);
    // A checkbox at this depth or shallower ends the ones that were open.
    while (openCheckboxes.length > 0 && (openCheckboxes.at(-1)?.indent ?? -1) >= indent) {
      openCheckboxes.pop();
    }
    const parent = openCheckboxes.at(-1)?.lineIndex ?? null;
    openCheckboxes.push({ indent, lineIndex });

    tasks.push({
      text: line.slice(match[0].length).trim(),
      done: state.toLowerCase() === 'x',
      partial: state === '-',
      state: checkboxState(state),
      // A box is a step, not a headline: Org stamps headlines only, and a ticking
      // that borrowed the block's timestamp would be a fact nobody wrote.
      closed: null,
      keyword: null,
      lineIndex,
      kind: 'checkbox',
      // A checkbox has no dates of its own; the block it sits in does.
      priority: enclosing?.priority ?? null,
      scheduled: enclosing?.scheduled ?? null,
      deadline: enclosing?.deadline ?? null,
      parked: false,
      parentLineIndex: parent,
    });
  });

  return tasks;
};

/** The stars and the space that every headline starts with. */
const HEADLINE_PREFIX = /^(\*+\s+)/;

/**
 * Replaces the keyword of a headline, and nothing else.
 *
 * Priority, title, tags, spacing and the line ending are copied verbatim, so a
 * state change is a one-word edit in the file rather than a rewrite — the same
 * discipline as the checkbox writer.
 *
 * @param content - Whole block.
 * @param facts - What the line already says.
 * @param lineIndex - Line holding the headline.
 * @param keyword - Keyword to write.
 * @returns The new content.
 */
const writeHeadlineKeyword = (
  content: string,
  facts: OrgHeadingFacts,
  lineIndex: number,
  keyword: string,
): string => {
  const lines = content.split('\n');
  const line = lines[lineIndex];
  const prefix = line === undefined ? null : HEADLINE_PREFIX.exec(line);
  if (line === undefined || prefix === null || facts.keyword === null) {
    return content;
  }

  lines[lineIndex] = `${prefix[1]}${keyword}${line.slice(prefix[1].length + facts.keyword.length)}`;
  return lines.join('\n');
};

/**
 * Switches a headline task between TODO and DONE.
 *
 * Only the keyword changes: priority, title, tags and spacing are left byte for
 * byte, so a toggle is a one-word edit rather than a rewrite. Org would add a
 * `CLOSED:` timestamp as well; that is deliberately not done here, because this
 * is a view over the user's text and not a workflow engine.
 *
 * A document's own keywords are read from the text when none are passed, so a
 * headline written `DOING` in a document that declares `TODO DOING | DONE`
 * finishes when it is ticked instead of ignoring the click.
 *
 * @param content - Whole block.
 * @param lineIndex - Line holding the headline.
 * @param keywords - The document's keywords; read from `content` when absent.
 * @returns The new content, unchanged when the line is not a task headline.
 */
export const toggleTaskKeyword = (
  content: string,
  lineIndex: number,
  keywords: TodoKeywordSet = readTodoKeywords(content),
  now: Date = new Date(),
): string => {
  const lines = content.split('\n');
  const line = lines[lineIndex];
  if (line === undefined) {
    return content;
  }

  const facts = analyzeHeading(line, keywords);
  if (!facts.isHeading || facts.keyword === null) {
    return content;
  }

  const next = keywordForState(
    keywords,
    stateOfKeyword(keywords, facts.keyword) === 'done' ? 'open' : 'done',
  );
  if (next === null) {
    return content;
  }

  const flipped = writeHeadlineKeyword(content, facts, lineIndex, next);
  return withClosedStamp(
    flipped,
    lineIndex,
    stateOfKeyword(keywords, next) === 'done' ? now : null,
  );
};

/**
 * Writes a task's state into the text it was found in (`F-TPM-003` AC2).
 *
 * The one writer behind the board's columns, and the reason a card can be
 * dropped somewhere: a checkbox changes one character, a headline changes its
 * keyword, and everything else in the file is left alone. A document that
 * cannot say the state — a headline asked to be "in progress" in a document
 * that never declared a second open keyword — is left exactly as it was rather
 * than given a keyword Org would not recognise.
 *
 * @param content - Whole block, or a note file.
 * @param lineIndex - Line holding the task.
 * @param state - State to write.
 * @param keywords - The document's keywords; read from `content` when absent.
 * @returns The new content, unchanged when the task cannot take that state.
 */
export const setTaskState = (
  content: string,
  lineIndex: number,
  state: TaskState,
  keywords: TodoKeywordSet = readTodoKeywords(content),
  now: Date = new Date(),
): string => {
  const line = content.split('\n')[lineIndex];
  if (line === undefined) {
    return content;
  }

  const facts = analyzeHeading(line, keywords);
  if (facts.isHeading && facts.keyword !== null) {
    const keyword = keywordForState(keywords, state);
    // Asking for the state it already has is not a change, so it stamps nothing:
    // a second `CLOSED:` time would be this product inventing a fact.
    if (keyword === null || keyword === facts.keyword) {
      return content;
    }
    return withClosedStamp(
      writeHeadlineKeyword(content, facts, lineIndex, keyword),
      lineIndex,
      stateOfKeyword(keywords, keyword) === 'done' ? now : null,
    );
  }

  return setCheckboxStateOnLine(content, lineIndex, CHECKBOX_STATE_OF[state]);
};
