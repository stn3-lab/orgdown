// What an agent said was related, after the program has checked it.
//
// The same rule as every other proposal this product takes from a model
// (`ADR-0008`, `ADR-0036`, `ADR-0038`): the answer is **data**, and the only
// thing it may name is something the program actually sent. An id nobody sent is
// dropped, so a suggestion that points at a document the user cannot open simply
// disappears rather than becoming a broken link — and the material itself is
// fetched by the caller from the documents it sent, never from the answer.
//
// The reading itself is shared (`shared/lib/ai/id-answer.ts`) because a second
// caller now asks the same shape of question; what belongs to this file is the
// part that is *this* prompt's contract: the array is called `related`.

import { readIdAnswer } from '@/shared/lib/ai/id-answer';
import { MAX_RELATED_SUGGESTIONS } from '@/ai/prompts/suggest-related-prompt';

/** One document the agent thinks is related. */
export interface RelatedSuggestion {
  /** Id of the document, which is guaranteed to have been sent. */
  readonly id: string;
  /** Why it is related, in the agent's words, trimmed to a line. */
  readonly why: string;
}

/**
 * Reads the related documents an agent proposed.
 *
 * @param answer - What the agent answered.
 * @param knownIds - The documents that were actually sent.
 * @returns The suggestions that can be acted on, in the agent's order.
 */
export const parseRelatedSuggestions = (
  answer: string,
  knownIds: Iterable<string>,
): readonly RelatedSuggestion[] =>
  readIdAnswer(answer, { key: 'related', knownIds, limit: MAX_RELATED_SUGGESTIONS }).map(
    ({ id, why }) => ({ id, why }),
  );
