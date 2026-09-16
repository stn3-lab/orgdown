/**
 * Turning a question into search terms (`F-IA-003`, `F-IA-009`).
 *
 * The chat's first draft fed the whole question to the search, and the search
 * matches one phrase (`packages/orgdown-index` `search.ts`): 「复盘怎么安排？」
 * asks for a sentence that appears in nobody's notes, so it found nothing and
 * the dock looked broken. A person asking that means 「复盘」 and 「安排」.
 *
 * So the question is reduced to the words in it — punctuation out, fillers out,
 * the run itself first and its two-character pieces after it — and only the
 * first few are used, because a search per term is a scan of the workspace. The
 * tokenizing itself is shared (`words.ts`), because the emerging-theme rules
 * count the same words across documents and two tokenizers would eventually
 * disagree about what a word is. Everything here is a heuristic and says so: the
 * caller searches the question itself last, so a question that *is* a phrase
 * still works.
 *
 * It lives in `shared/` rather than beside the chat because it is not a chat
 * rule: "which documents are worth putting in front of the reader" is asked by
 * the workspace index too, when it has to choose the part of a large workspace an
 * agent will see (`ADR-0176`).
 */

import { wordsIn } from './words';

/** Most terms one question is allowed to become. */
export const MAX_SEARCH_TERMS = 4;

/**
 * Reduces a question to the terms worth searching for.
 *
 * @param question - What the user asked.
 * @returns Up to {@link MAX_SEARCH_TERMS} terms, most specific first; empty when
 *   the question only asks, in which case the caller searches it as typed.
 */
export const searchTermsOf = (question: string): readonly string[] =>
  wordsIn(question).slice(0, MAX_SEARCH_TERMS);
