/**
 * Writing the two dates a task can carry (`F-TPM-001`, `ADR-0029`).
 *
 * Editing a date means editing **one Org line**, and the line belongs to a
 * heading rather than to the task:
 *
 * ```org
 * * TODO Write the report
 *   SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>
 * ```
 *
 * A headline task owns its own planning line. A checkbox does not: its dates are
 * the block's, inherited from the heading it was written under, which is why the
 * caller has to ask {@link planningOwner} which heading a row is really about
 * and say so in the interface. Moving a date without saying which line moved
 * would be this application editing somebody else's text on their behalf.
 *
 * Everything here is line-scoped and byte-preserving: the entry that changes is
 * the entry named, and the rest of the line — the other date, its repeater, the
 * spacing, the user's own `CLOSED:` stamp — is copied through untouched.
 */

import { parseOrgDocument } from './document.ts';
import type { TodoKeywordSet } from './keywords.ts';
import {
  formatPlanningStamp,
  IS_PLANNING_LINE,
  KEYWORD_OF,
  setPlanningValue,
  type PlanningKind,
} from './planning-line.ts';
import { extractTasks, parsePlanningLine } from './tasks.ts';

/*
 * The line's own vocabulary lives in `planning-line.ts`, because the task state
 * change writes into the same line (`F-TPM-001`'s `CLOSED:`) and two writers may
 * not disagree about it. Re-exported so the callers that have always reached for
 * it here keep working.
 */
export { formatPlanningStamp, IS_PLANNING_LINE, type PlanningKind } from './planning-line.ts';

/**
 * The heading whose planning line a task's dates live on.
 *
 * The innermost heading that contains the line: for a headline task that is the
 * task itself, and for a checkbox it is the block the checkbox was written in —
 * which is the answer the interface has to show before it offers to change
 * anything.
 *
 * @param content - Whole document, entry or note body.
 * @param lineIndex - Zero-based line of the task.
 * @returns The heading's line, or `null` when the line is above every heading.
 */
export const planningOwner = (content: string, lineIndex: number): number | null => {
  const lines = content.split('\n');
  if (lines[lineIndex] === undefined) {
    return null;
  }
  if (/^\*+\s/.test(lines[lineIndex] ?? '')) {
    return lineIndex;
  }

  const headings = parseOrgDocument(content).headings;
  const enclosing = [...headings].reverse().find((heading) => heading.line < lineIndex);
  return enclosing === undefined ? null : enclosing.line;
};

/**
 * Whether a task's date is the task's own or its block's.
 *
 * A headline owns its planning line; a checkbox inherits the block's. The
 * interface uses this to say which one it is about to change (`ADR-0029`).
 *
 * @param content - Whole document, entry or note body.
 * @param lineIndex - Zero-based line of the task.
 * @returns `'own'`, `'block'`, or `null` when there is no heading to write to.
 */
export const planningOwnership = (
  content: string,
  lineIndex: number,
): 'own' | 'block' | null => {
  const owner = planningOwner(content, lineIndex);
  if (owner === null) {
    return null;
  }
  return owner === lineIndex ? 'own' : 'block';
};

/**
 * What a task's dates currently are, read from the line they live on.
 * @param content - Whole document, entry or note body.
 * @param lineIndex - Zero-based line of the task.
 * @returns The two dates as the file states them, or `null` when nothing owns them.
 */
export const planningDatesOf = (
  content: string,
  lineIndex: number,
): { readonly scheduled: string | null; readonly deadline: string | null } | null => {
  const owner = planningOwner(content, lineIndex);
  if (owner === null) {
    return null;
  }
  const parsed = parsePlanningLine(content.split('\n')[owner + 1] ?? '');
  return {
    scheduled: parsed.scheduled?.day ?? null,
    deadline: parsed.deadline?.day ?? null,
  };
};

/**
 * Sets or clears one date on a planning line.
 *
 * Works on the line itself — indentation, the other date and any `CLOSED:` stamp
 * come back untouched — because a journal entry keeps its planning line apart
 * from its content ({@link setJournalEntryPlanning}), while a note's heading
 * keeps one among its body lines.
 *
 * @param line - The planning line as written, or `null` when there is none.
 * @param kind - Which date to write.
 * @param day - Local day to write, or `null` to clear that date.
 * @returns The new line, or `null` when nothing is left on it.
 */
export const setPlanningEntry = (
  line: string | null,
  kind: PlanningKind,
  day: string | null,
): string | null => {
  const current = line ?? '';
  const keyword = KEYWORD_OF[kind];
  const body = current.trim();

  /*
   * A repeater already written for that date is kept: "every Friday" is a fact
   * about the commitment, and a date picker that silently dropped it would change
   * what the task means.
   */
  const existing = new RegExp(`\\b${keyword}:\\s*(<[^>]*>|\\[[^\\]]*\\])`, 'i').exec(body);
  const kept =
    existing === null ? null : /\s(\+\+?|\.\+)(\d+)([dwmy])\b/.exec(existing[1] as string);

  return setPlanningValue(
    line,
    keyword,
    day === null
      ? null
      : formatPlanningStamp(day, kept === null ? null : `${kept[1]}${kept[2]}${kept[3]}`),
  );
};

/**
 * Sets or clears one of a task's dates.
 *
 * The write is the smallest one that expresses the change: the named entry is
 * replaced or removed on the line it already sits on, and a line that was not
 * there yet is inserted directly under the heading — where Org writes one, and
 * before the `:PROPERTIES:` drawer, which is where Emacs keeps them.
 *
 * A repeater already written for that date is **kept** when the day moves:
 * "every Friday" is a fact about the commitment, and a date picker that silently
 * dropped it would change what the task means.
 *
 * @param content - Whole document, entry or note body.
 * @param taskLine - Zero-based line of the task whose date is changing.
 * @param kind - `'scheduled'` (when to start) or `'deadline'` (when it is due).
 * @param day - Local day to write, or `null` to clear the date.
 * @returns The new content, unchanged when there is no heading to write to.
 */
export const setPlanningDate = (
  content: string,
  taskLine: number,
  kind: PlanningKind,
  day: string | null,
): string => {
  const owner = planningOwner(content, taskLine);
  if (owner === null) {
    return content;
  }

  const lines = content.split('\n');
  const planningLine = lines[owner + 1] ?? '';

  if (IS_PLANNING_LINE.test(planningLine)) {
    const next = setPlanningEntry(planningLine, kind, day);
    if (next === null) {
      lines.splice(owner + 1, 1);
    } else {
      lines[owner + 1] = next;
    }
    return lines.join('\n');
  }

  if (day === null) {
    return content;
  }

  /*
   * No planning line yet: write one at the column Org uses, directly under the
   * heading — which is above any properties drawer, and above the task's own
   * body.
   */
  lines.splice(owner + 1, 0, `  ${KEYWORD_OF[kind]}: ${formatPlanningStamp(day)}`);
  return lines.join('\n');
};

/**
 * The tasks whose dates a document can edit, and on which heading.
 *
 * Exported for the callers that want to warn before writing: a checkbox's date
 * belongs to the block it sits in, so a change made from that row changes every
 * sibling's inherited date too.
 *
 * @param content - Whole document, entry or note body.
 * @param keywords - The document's keywords; read from the content when absent.
 * @returns One entry per task, in line order.
 */
export const planningTargets = (
  content: string,
  keywords?: TodoKeywordSet,
): readonly {
  readonly taskLine: number;
  readonly ownerLine: number;
  readonly ownership: 'own' | 'block';
}[] =>
  extractTasks(content, keywords).flatMap((task) => {
    const owner = planningOwner(content, task.lineIndex);
    if (owner === null) {
      return [];
    }
    return [
      {
        taskLine: task.lineIndex,
        ownerLine: owner,
        ownership: owner === task.lineIndex ? ('own' as const) : ('block' as const),
      },
    ];
  });
