// Which of the words the program counted an agent thought were a theme, and
// what it would call them.
//
// The reading is shared (`shared/lib/ai/id-answer.ts`) and the rule is the one
// every proposal in this product follows (`ADR-0008`, `ADR-0036`): the answer is
// data that may only name what the program sent. Here the id is a *word* rather
// than a document — the program counted it, so the program can check it — and
// the extra field is the name the agent suggests.
//
// The name is normalised here, not in the prompt's prose: `tagNameFrom` is the
// same function the write uses (`packages/orgdown-core`), so what a card shows
// a user before they press the button is exactly what would land in the file.

import { tagNameFrom } from '@orgdown/orgdown-core';
import { readIdAnswer } from '@/shared/lib/ai/id-answer';
import { MAX_THEME_PROPOSALS } from '@/ai/prompts/emerging-themes-prompt';

/** One theme an agent named. */
export interface ThemeProposal {
  /** The word the program counted, guaranteed to have been sent. */
  readonly id: string;
  /** The tag name that would be written, normalised. */
  readonly name: string;
  /** What the theme is, in the agent's words, trimmed to a line. */
  readonly why: string;
}

/**
 * Reads the themes an agent proposed.
 *
 * A proposal whose name normalises to nothing is dropped: a card that offers to
 * write `#` onto four files is not an offer.
 *
 * @param answer - What the agent answered.
 * @param knownIds - The words that were actually sent.
 * @param limit - How many proposals to keep at most (`F-IA-005` AC32); the
 *   prompt's own ceiling when the caller has no opinion.
 * @returns The proposals that can be acted on, in the agent's order.
 */
export const parseThemeProposals = (
  answer: string,
  knownIds: Iterable<string>,
  limit: number = MAX_THEME_PROPOSALS,
): readonly ThemeProposal[] =>
  readIdAnswer(answer, {
    key: 'themes',
    knownIds,
    limit,
    fields: ['name'],
  }).flatMap((entry): readonly ThemeProposal[] => {
    const name = tagNameFrom(entry.extra.name ?? '');
    return name === '' ? [] : [{ id: entry.id, name, why: entry.why }];
  });
