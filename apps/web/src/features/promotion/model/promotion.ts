/**
 * Promotion: a capture becoming something you work on (`F-CI-001` US4).
 *
 * The Inbox is a log, not a queue (`ADR-0025`), and the way out of it is not
 * "empty this" but *promote that*: turn a record into a task, put it on today, or
 * carry it into an output. Every one of those is **additive** — the record stays
 * where it was written, word for word — which is what makes it a safe thing to
 * do while thinking.
 *
 * The writes live here rather than in the page because they are edits to Org
 * text, and an edit is worth having one definition of: the task line is appended
 * to the entry it came from, so the task inherits that entry's dates and its
 * source link leads back to the thought (`ADR-0030`).
 */

import { CHECKBOX_LINE_PATTERN } from '@orgdown/orgdown-core';

/** What a promotion is working from: the record, and any selection inside it. */
export interface PromotionSource {
  /** The entry's whole content. */
  readonly content: string;
  /** Text the user selected inside the entry, or `null` for the whole record. */
  readonly selection: string | null;
}

/**
 * The first line that has anything on it.
 * @param text - Any text.
 * @returns The line, trimmed, or `''`.
 */
const firstMeaningfulLine = (text: string): string =>
  text.split('\n').find((line) => line.trim() !== '')?.trim() ?? '';

/**
 * How a promotion names what it is promoting.
 *
 * A selection wins over the record it was made in: "based on this part" is a
 * different act from "based on this note", and the user who highlighted a
 * sentence meant that sentence. Only one line is kept, because everything
 * downstream of this — a task, a title — is a line.
 *
 * @param source - The record and the selection, if any.
 * @returns A single line of text, possibly empty.
 */
export const promotionTitle = (source: PromotionSource): string => {
  const selected = firstMeaningfulLine(source.selection ?? '');
  return selected === '' ? firstMeaningfulLine(source.content) : selected;
};

/** The task text a checkbox line carries, without its marker. */
const taskTextOf = (line: string): string => line.replace(CHECKBOX_LINE_PATTERN, '').trim();

/**
 * Whether the record already carries this task.
 *
 * Promoting twice should be a no-op rather than a second identical line: the
 * user asked for the thought to become work, and it already is.
 *
 * @param content - The record's content.
 * @param text - Task text to look for.
 * @returns `true` when a checkbox with that text is already there.
 */
export const hasTask = (content: string, text: string): boolean =>
  content
    .split('\n')
    .filter((line) => CHECKBOX_LINE_PATTERN.test(line))
    .some((line) => taskTextOf(line) === text);

/** A record with a task appended to it. */
export interface PromotedTask {
  /** The entry's content with the task line added. */
  readonly content: string;
  /** Zero-based line the task landed on, for a caller that wants to file it. */
  readonly lineIndex: number;
  /** Whether anything was added; `false` when the task was already there. */
  readonly added: boolean;
}

/**
 * Appends a checkbox task to the record it was promoted from (`AC2c`).
 *
 * The line goes at the **end** of the entry's content, because that is the end
 * of the thought: the original text keeps its place and its shape, and the task
 * joins the block — so it inherits the entry's dates (`ADR-0030`) and the task
 * list's link back to it leads to the record rather than to a copy.
 *
 * @param source - The record and the selection, if any.
 * @returns The new content, the task's line and whether it was added.
 */
export const promoteToTask = (source: PromotionSource): PromotedTask => {
  const text = promotionTitle(source);
  const lines = source.content.split('\n');
  if (text === '' || hasTask(source.content, text)) {
    return {
      content: source.content,
      lineIndex: lines.findIndex((line) => CHECKBOX_LINE_PATTERN.test(line)),
      added: false,
    };
  }

  // A trailing blank line would push the task away from what it belongs to.
  while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') {
    lines.pop();
  }
  lines.push(`- [ ] ${text}`);

  return { content: lines.join('\n'), lineIndex: lines.length - 1, added: true };
};
