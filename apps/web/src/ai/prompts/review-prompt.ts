// [时间线页 / 回顾] - 把一段时间里的条目汇总成一份回顾。
//
// Inputs:
//   - period: string - 时间范围的名字，例如「今天」或「本周」。
//   - entries: readonly ReviewEntry[] - 这段时间里的条目，编号从 1 开始。
//   - neighbours: readonly ReviewEntry[] - 可选：**不在**这段时间里、但与它们相邻的记录
//     （共同标签或互相引用，F-LR-003 US3.5）。编号接在条目之后，提示词里明确说明它们不属于
//     这个时间范围。
// Outputs:
//   - 一份分三节的回顾：「做了什么」「还没做完」「值得接上的线头」，每节最多三条；
//     引用条目时写编号与日期（如 [1]（9月14日））；材料没有的不要补充。
//
// IMPORTANT: If the underlying business logic, related UI, or data structures change,
// this prompt and its header comment MUST be reviewed and updated accordingly.

import type { PromptModule } from '../types/promptTypes';

/** One journal entry handed to the agent. */
export interface ReviewEntry {
  /**
   * `orgdown://` reference of the entry, when it has one.
   *
   * Not part of the prompt: it travels with the entry so a saved review can
   * link back to what it summarised.
   */
  readonly reference?: string;
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** The entry's text. */
  readonly text: string;
}

/** Input accepted by {@link reviewPrompt}. */
export interface ReviewInput {
  /** What the range is called on screen. */
  readonly period: string;
  readonly entries: readonly ReviewEntry[];
  /**
   * Documents next to the period's entries, which are **not** in the period
   * (`F-LR-003` US3.5).
   *
   * What the user's own tags and links connect to them: the note that says the
   * same thing in different words, the thought this week's work grew out of.
   * They are offered rather than asserted — the agent decides whether any of
   * them belongs in the review, and the instructions say so.
   */
  readonly neighbours?: readonly ReviewEntry[];
}

/**
 * How many entries are sent.
 *
 * The newest ones, because a review of a period with more entries than this is
 * about where the period ended. The prompt says the material may be partial, so
 * the agent does not claim to have seen everything.
 */
export const MAX_REVIEW_ENTRIES = 30;

/** How much of one entry is sent, in characters. */
export const MAX_REVIEW_ENTRY_CHARACTERS = 800;

/**
 * How many neighbouring documents are offered.
 *
 * Small on purpose: these do not belong to the period, so every one of them is a
 * guess. A short list the agent reads carefully beats a long one it skims.
 */
export const MAX_REVIEW_NEIGHBOURS = 8;

const INSTRUCTIONS = [
  '你是用户记录的回顾者。下面给出「时间范围」和这段时间里记下的条目。',
  '',
  '要求：',
  '1. 只根据材料写。材料里没有的不要补充，也不要用常识或日期推断。',
  '2. 输出三节，标题依次为「做了什么」「还没做完」「值得接上的线头」，每节最多三条；',
  '   某一节材料里没有内容，就写「（无）」。',
  '3. 引用条目时写编号与日期，例如 [1]（9月14日）；不要把条目整段抄过来。',
  '4. 不要写鼓励、评价或建议，除非材料里用户自己提出了。',
  '5. 用材料所用的语言写；材料是中文就用中文。',
  '6. 另有「相邻的记录」：它们**不在**这个时间范围里，只是在标签或引用上和这些条目有关。',
  '   只在确实与这段时间的内容相关时才引用它们，并同样写编号与日期；不要把相邻当成这段时间发生的事，',
  '   也不要为了凑满三条而引用它们。',
].join('\n');

/**
 * Cuts an entry to the part that fits the prompt.
 * @param text - Entry text.
 * @returns The text, marked when it was cut.
 */
const shorten = (text: string): string =>
  text.length <= MAX_REVIEW_ENTRY_CHARACTERS
    ? text
    : `${text.slice(0, MAX_REVIEW_ENTRY_CHARACTERS)}…（已截断）`;

/** Renders the day as a person would say it, e.g. `9月14日`. */
const shortDay = (day: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (match === null) {
    return day;
  }
  return `${Number(match[2])}月${Number(match[3])}日`;
};

/**
 * Writes a review of a period from the entries in it (`F-IA-003`).
 *
 * The shape is fixed on purpose: a review that wanders is pleasant to read and
 * useless to act on, and the three sections answer the three questions someone
 * actually opens their journal with — what happened, what is open, and what is
 * worth picking up again.
 */
export const reviewPrompt: PromptModule<ReviewInput> = {
  id: 'review',
  version: '1',

  build: ({ period, entries, neighbours = [] }) => {
    /*
     * Sorted by day, and a period that overflows keeps its end: a review of a
     * long span is about where the span got to. The caller's order does not
     * matter, because the days are in the entries.
     */
    const ordered = [...entries].sort((left, right) =>
      left.day === right.day ? 0 : left.day < right.day ? -1 : 1,
    );
    const material = ordered.slice(Math.max(0, ordered.length - MAX_REVIEW_ENTRIES));
    const rendered =
      material.length === 0
        ? '（这段时间没有条目。）'
        : material
            .map((entry, index) => `[${index + 1}] ${shortDay(entry.day)}\n${shorten(entry.text)}`)
            .join('\n\n');

    /*
     * Neighbours are numbered after the period's entries, so one number means
     * one document in the whole prompt — the citation in the answer and the row
     * in the source list are the same thing.
     */
    const offered = neighbours.slice(0, MAX_REVIEW_NEIGHBOURS);
    const neighbourText =
      offered.length === 0
        ? []
        : [
            '',
            '相邻的记录（不在这个时间范围里）：',
            offered
              .map(
                (entry, index) =>
                  `[${material.length + index + 1}] ${shortDay(entry.day) || '（没有日期）'}\n${shorten(
                    entry.text,
                  )}`,
              )
              .join('\n\n'),
          ];

    return [
      INSTRUCTIONS,
      '',
      `时间范围：${period}`,
      material.length < entries.length ? '（条目较多，这里是最新的一部分。）' : '',
      '',
      '条目：',
      rendered,
      ...neighbourText,
    ]
      .filter((line) => line !== '')
      .join('\n');
  },
};
