// Which of the candidates an agent thought were worth going back to.
//
// The reading is shared (`shared/lib/ai/id-answer.ts`) and the rule is the one
// every proposal in this product follows (`ADR-0008`, `ADR-0036`): the answer is
// data that may only name what the program sent, so a card can never point at a
// document the user cannot open, and the document itself is fetched from what
// was sent rather than from the answer.
//
// What belongs to this file is *this* prompt's contract — the array is called
// `picks` — and the fact that the rules already found something: unlike a search
// that came back empty, an empty answer here means "the structure looked
// suspicious and the content was not worth it", which is a real answer.

import { readIdAnswer } from '@/shared/lib/ai/id-answer';
import { MAX_REVISIT_PICKS } from '@/ai/prompts/revisit-prompt';

/** One document the agent picked. */
export interface RevisitPick {
  /** Namespaced id, guaranteed to have been sent. */
  readonly id: string;
  /** Why it is worth looking at now, in the agent's words, trimmed to a line. */
  readonly why: string;
}

/**
 * Reads the documents an agent picked out of the candidates.
 *
 * @param answer - What the agent answered.
 * @param knownIds - The candidates that were actually sent.
 * @param limit - How many picks to keep at most (`F-IA-005` AC32); the prompt's
 *   own ceiling when the caller has no opinion.
 * @returns The picks that can be acted on, in the agent's order.
 */
export const parseRevisitPicks = (
  answer: string,
  knownIds: Iterable<string>,
  limit: number = MAX_REVISIT_PICKS,
): readonly RevisitPick[] =>
  readIdAnswer(answer, { key: 'picks', knownIds, limit }).map(
    ({ id, why }) => ({ id, why }),
  );
