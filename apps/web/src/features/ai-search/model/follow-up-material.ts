import { MAX_ANSWER_SOURCES, type WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';

/**
 * The material a follow-up is answered from (`F-IA-003`, `B5`, `ADR-0177`).
 *
 * A conversation about a workspace drifts: the first question finds eight
 * documents and the third one names something else entirely — 「那装修清单呢？」
 * — and until now it was answered from the first question's material, because
 * the material never moved. A follow-up that **names** something is a question
 * the first retrieval never answered, and a search can answer it.
 *
 * Three rules, and the last two are the interesting ones:
 *
 * * **what the follow-up found leads.** The question being answered *now* is the
 *   follow-up's, so the documents that answer it have to be inside the prompt's
 *   budget. This is deliberately not "append what is new": the conversation's
 *   first question usually fills every slot, and an append would be a search
 *   whose results are always dropped.
 * * **it may not take more than half of that budget.** A follow-up does not get
 *   to rewrite the conversation it is part of. This is not decoration: the
 *   sentence 「那第二点呢」 reduces to the words 「第二」「二点」, so searching for
 *   it *does* run — and an unbounded search would let a phrase that merely shares
 *   a word with the workspace push out the very documents the answer was about.
 *   Half is the largest share that leaves the conversation recognisable in its
 *   own turn.
 * * **the material the conversation already had follows**, in its own order, so
 *   a follow-up that half-remembers something keeps what is on screen.
 *
 * The number is the prompt's own budget ({@link MAX_ANSWER_SOURCES}), because
 * the sources a turn lists are the sources it numbers: an interface that listed
 * twelve while the prompt numbered eight would make every citation past the
 * eighth point at nothing.
 */

/**
 * What makes two sources the same document.
 *
 * The reference when the document has one — that is its identity everywhere else
 * in the product (`ADR-0025`) — and the day plus the label for material that has
 * none, which is what a hand-attached or freshly captured document looks like.
 *
 * @param source - One document handed to the agent.
 * @returns A key that is equal exactly when two rows are the same material.
 */
export const sourceIdentity = (source: WorkspaceAnswerSource): string =>
  source.reference ?? `${source.day}\u0000${source.label}`;

/**
 * Merges what a follow-up found with what the conversation already had.
 *
 * @param found - What the follow-up's own search returned; may be empty.
 * @param previous - The material the last turn was answered from.
 * @param limit - How many documents the prompt may number.
 * @returns The material for this turn, at most `limit` documents.
 */
export const followUpMaterial = (
  found: readonly WorkspaceAnswerSource[],
  previous: readonly WorkspaceAnswerSource[],
  limit: number = MAX_ANSWER_SOURCES,
): readonly WorkspaceAnswerSource[] => {
  /** How much of the budget the search may claim this time. */
  const forSearch = previous.length === 0 ? limit : Math.floor(limit / 2);
  const seen = new Set<string>();
  const merged: WorkspaceAnswerSource[] = [];
  for (const source of [...found.slice(0, forSearch), ...previous]) {
    const identity = sourceIdentity(source);
    if (seen.has(identity)) {
      continue;
    }
    seen.add(identity);
    merged.push(source);
    if (merged.length === limit) {
      break;
    }
  }
  return merged;
};

/**
 * Which of these documents are new to the conversation.
 *
 * Derived rather than remembered: a turn lists the sources it was answered from,
 * and "which of them this question had not seen before" is a comparison of two
 * of those lists. The card says it out loud, because a material list that grew
 * without saying so is an answer citing a document the reader never agreed to
 * send.
 *
 * @param previous - The material the last turn was answered from.
 * @param sources - The material this turn was answered from.
 * @returns The documents in `sources` that `previous` did not have.
 */
export const sourcesNewToTurn = (
  previous: readonly WorkspaceAnswerSource[],
  sources: readonly WorkspaceAnswerSource[],
): readonly WorkspaceAnswerSource[] => {
  const known = new Set(previous.map(sourceIdentity));
  return sources.filter((source) => !known.has(sourceIdentity(source)));
};
