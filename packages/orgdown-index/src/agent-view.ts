/**
 * Which part of the workspace an agent is shown (`F-IA-003`, `ADR-0176`).
 *
 * "Ask the user's own agent which of these is about it" needs a list, and a
 * workspace does not fit in a prompt. Something has to choose, and until now the
 * choice was accidental: the index was the entries first and the notes after
 * them, and the cap took the front of that list. A workspace with more than two
 * hundred entries therefore sent **no note at all** — the curated layer, the one
 * somebody deliberately wrote down and titled, disappeared from the question
 * exactly when the workspace got big enough to need it. Nothing was broken in a
 * test that had 5 notes; nothing was broken in a workspace nobody had used for a
 * year either. It was broken in the middle: the shape every real user reaches.
 *
 * So the choice is written down and it is two rules:
 *
 * * **the notes come first.** They are the layer where "what am I about" lives,
 *   they are few by construction (a file per title, made on purpose) and the
 *   entries are the firehose. A limit is a budget, and a budget spent entirely
 *   on the last fortnight is a budget spent on the least considered writing in
 *   the workspace.
 * * **what the question mentions comes first inside each layer** — the terms the
 *   caller already reduced the question to (`shared/lib/text/search-terms.ts`),
 *   matched over folded text (`fold.ts`), more terms first, and a term in the
 *   title ahead of a term in the body. Everything else keeps its own order.
 *
 * This is a **candidate ordering, not a relevance claim**: it decides what a
 * model gets to read, and the model decides what matters (`ADR-0008`,
 * `ADR-0036`). It is derived on every read from the documents themselves, with
 * nothing kept (`ADR-0002`), and it cannot make a document appear or vanish from
 * the workspace — only from one question's prompt.
 */

import { foldForMatch } from '@orgdown/orgdown-core';

/** A document, as much of it as this rule needs. */
export interface AgentCandidateDocument {
  /** `note`, `journal`, or whatever else a caller indexes. */
  readonly kind: string;
  readonly id: string;
  /** Title, or an entry's first line. */
  readonly title: string;
  /** Body text, for the terms to be found in. */
  readonly text: string;
  /**
   * Local day, for the recency tiebreak; `''` when the document has none.
   *
   * ISO days compare correctly as strings, which is why this is the shape the
   * index already carries rather than a timestamp.
   */
  readonly day: string;
}

/** How to choose the part of a workspace to show. */
export interface AgentViewOptions {
  /** Terms from the question, most specific first; `[]` when there is none. */
  readonly terms?: readonly string[];
  /** How many documents may be sent. */
  readonly limit: number;
}

/** The kind that is the workspace's curated layer. */
const NOTE_KIND = 'note';

/**
 * How many of the question's terms a document contains.
 *
 * Distinct terms, not occurrences: a document that says 「复盘」 nine times and
 * one that says it once are both about 复盘, and counting repetitions would put
 * the longest document on top of every question.
 *
 * @param foldedTerms - The question's terms, already folded.
 * @param foldedTitle - The document's folded title.
 * @param foldedText - The document's folded body.
 * @returns How many it holds, and how many of those are in its title.
 */
const termsHeld = (
  foldedTerms: readonly string[],
  foldedTitle: string,
  foldedText: string,
): { readonly matched: number; readonly inTitle: number } => {
  let matched = 0;
  let inTitle = 0;
  for (const term of foldedTerms) {
    if (foldedTitle.includes(term)) {
      matched += 1;
      inTitle += 1;
      continue;
    }
    if (foldedText.includes(term)) {
      matched += 1;
    }
  }
  return { matched, inTitle };
};

/**
 * Chooses the documents to put in front of an agent.
 *
 * The order is stable for documents that are alike in every respect the rule
 * looks at, so the same workspace and the same question produce the same prompt.
 *
 * @param documents - The workspace, in the index's own order.
 * @param options - The question's terms, and how many may be sent.
 * @returns The documents to send, at most `limit` of them.
 */
export const agentView = <Document extends AgentCandidateDocument>(
  documents: readonly Document[],
  options: AgentViewOptions,
): readonly Document[] => {
  const terms = (options.terms ?? []).map(foldForMatch).filter((term) => term !== '');

  const chosen = documents.map((document, index) => {
    /*
     * Folding a whole workspace costs real milliseconds, so it is skipped
     * entirely when there is no question: the caller with nothing to compare
     * against still wants the notes-first order, and that needs no text read.
     */
    const { matched, inTitle } =
      terms.length === 0
        ? { matched: 0, inTitle: 0 }
        : termsHeld(terms, foldForMatch(document.title), foldForMatch(document.text));
    return {
      document,
      index,
      layer: document.kind === NOTE_KIND ? 0 : 1,
      matched,
      inTitle,
    };
  });

  chosen.sort((left, right) => {
    if (left.layer !== right.layer) {
      return left.layer - right.layer;
    }
    if (left.matched !== right.matched) {
      return right.matched - left.matched;
    }
    if (left.inTitle !== right.inTitle) {
      return right.inTitle - left.inTitle;
    }
    if (left.document.day !== right.document.day) {
      return right.document.day.localeCompare(left.document.day);
    }
    return left.index - right.index;
  });

  return chosen.slice(0, Math.max(0, options.limit)).map((entry) => entry.document);
};
