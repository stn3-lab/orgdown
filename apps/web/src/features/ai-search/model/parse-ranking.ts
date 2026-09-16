/**
 * Reading a relevance ranking out of an agent's answer (`F-IA-003`).
 *
 * The prompt asks for `n. reason` lines and the interface reads them back by
 * number, because the agent cannot know our identifiers and one it invented
 * would be a link that goes nowhere.
 *
 * Two rules keep the answer trustworthy:
 *
 * * **a candidate the agent did not mention is not lost** — the caller appends
 *   the rest in the order the scan found them, so a ranking is a reordering of
 *   what was there, never a filter. A model that forgets half the list must not
 *   be able to hide half the user's notes;
 * * **nonsense is ignored rather than obeyed** — a number out of range, a
 *   repeat, or a line that is not a ranking row.
 */

/** One row of a ranking. */
export interface RankedResult {
  /** Zero-based index into the candidates that were sent. */
  readonly index: number;
  /** Why the agent put it there, in its own words. */
  readonly reason: string;
}

/** A numbered row: `3. reason`, tolerating the punctuation people type. */
const ROW = /^\s*[-*]?\s*(\d+)\s*[.、)）\]]?\s*(.*)$/;

/** What the agent says when nothing in the list is relevant. */
const NOTHING = /^\s*(没有|无|none)\.?\s*$/i;

/**
 * Reads the ranking.
 *
 * @param answer - The agent's answer.
 * @param count - How many candidates were sent.
 * @returns Rows in the order the agent ranked them; empty when it found nothing
 *   relevant, or when the answer was not a ranking at all.
 */
export const parseRanking = (answer: string, count: number): readonly RankedResult[] => {
  const rows: RankedResult[] = [];
  const seen = new Set<number>();

  for (const line of answer.split('\n')) {
    if (NOTHING.test(line)) {
      // "None of these is relevant" is an answer, and a real one: the caller
      // keeps the scan's order rather than inventing a ranking.
      return [];
    }

    const match = ROW.exec(line);
    if (match === null) {
      continue;
    }

    const index = Number.parseInt(match[1] as string, 10) - 1;
    if (!Number.isInteger(index) || index < 0 || index >= count || seen.has(index)) {
      continue;
    }

    seen.add(index);
    rows.push({ index, reason: (match[2] as string).trim() });
  }

  return rows;
};

/**
 * Applies a ranking to a list, keeping everything.
 *
 * @param items - Candidates that were sent, in their original order.
 * @param ranking - Rows from {@link parseRanking}.
 * @returns Every item, ranked ones first and the rest in their original order.
 */
export const applyRanking = <T>(
  items: readonly T[],
  ranking: readonly RankedResult[],
): readonly T[] => {
  const ranked = ranking.flatMap((row) => {
    const item = items[row.index];
    return item === undefined ? [] : [item];
  });
  const rest = items.filter((_item, index) => !ranking.some((row) => row.index === index));

  return [...ranked, ...rest];
};
