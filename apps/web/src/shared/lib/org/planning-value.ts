import { IS_PLANNING_LINE, parsePlanningLine } from '@orgdown/orgdown-core';
import { describeDue, type DueTone } from '../date/task-due';

/** What a planning line says, in the words this application says dates with. */
export interface PlanningValue {
  /** The sentence: 「截止 9月21日」, 「计划 明天」, 「截止 昨天 · 逾期 1 天」. */
  readonly label: string;
  /** The second half, when one date has something to add about the other. */
  readonly note: string | null;
  /** How loudly to state it. */
  readonly tone: DueTone;
  /** The repeater as written (`+1w`), or `null`. */
  readonly repeater: string | null;
}

/**
 * Reads a planning line as the answer to "when".
 *
 * `SCHEDULED:` and `DEADLINE:` are Org's spelling of two different promises —
 * when somebody meant to start, and what they owe — and the task list has said
 * them in words for a while (`describeDue`). Two surfaces now say them the same
 * way: the reading surface since `ADR-0058`, and live preview since `ADR-0257`,
 * which is why the sentence is assembled here rather than in either of them.
 *
 * The countdown window is off (`0` days of warning) on purpose: "还有 N 天" is a
 * question about *today*, and a document read in a month should not be quoting a
 * number it no longer means. What is late is still said, because that is a fact
 * about the date itself. A line that carries no date — a `CLOSED:` stamp on its
 * own — is `null`: there is nothing to say, and the line stays as it was
 * written.
 *
 * @param line - A single line of Org text.
 * @param today - Local day, `YYYY-MM-DD`, injectable for tests.
 * @returns The sentence, or `null` when the line states no date.
 */
export const planningValueOf = (line: string, today: string): PlanningValue | null => {
  if (!IS_PLANNING_LINE.test(line)) {
    return null;
  }

  const planning = parsePlanningLine(line);
  if (planning.scheduled === null && planning.deadline === null) {
    return null;
  }

  const due = describeDue(
    { deadline: planning.deadline, scheduled: planning.scheduled, priority: null },
    today,
    0,
  );

  return {
    label: due.label,
    note: due.note,
    tone: due.tone,
    repeater: planning.deadline?.repeater ?? planning.scheduled?.repeater ?? null,
  };
};
