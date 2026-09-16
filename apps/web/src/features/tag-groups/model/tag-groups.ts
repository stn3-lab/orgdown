// Which flat tags an agent thought belonged together, and how one group becomes a write.
//
// The split this product uses everywhere (`ADR-0008`, `ADR-0036`, `ADR-0071`): the
// **program** states the rule — which tags have no namespace, and how much is behind
// each — the **agent** reads that and says what belongs together, and the **user's
// hand** writes it: a proposal becomes a rename only when the button on the card is
// pressed.
//
// The reading of the answer is the shared one (`shared/lib/ai/id-answer`), with the
// group shape: an answer may only name tags the program sent, a group that loses its
// members to that filter disappears, and a name is normalised here rather than in the
// prompt's prose so that what a card shows is what would land in the files.

import { tagNameFrom } from '@orgdown/orgdown-core';
import { MAX_TAG_GROUPS } from '@/ai/prompts/tag-groups-prompt';
import { readGroupAnswer } from '@/shared/lib/ai/id-answer';

/** One tag as the vocabulary knows it. */
export interface FlatTag {
  /** Tag name, without the `#`. */
  readonly name: string;
  /** How many entries carry it. */
  readonly count: number;
}

/** One proposed namespace, and the tags that would move under it. */
export interface TagGroupProposal {
  /** The namespace, normalised the way the files would get it. */
  readonly name: string;
  /** The flat tags to move under it, all of them ones the program sent. */
  readonly tags: readonly string[];
  /** Why they belong together, in the agent's words. */
  readonly why: string;
}

/**
 * The tags a hierarchy could be made out of.
 *
 * Only the flat ones: a tag that already has a namespace was grouped by the user
 * once, and re-sorting somebody's existing decision is not what was asked for. The
 * order is by how much is behind each, because the words worth grouping are the ones
 * being used.
 *
 * @param tags - The vocabulary, with counts.
 * @returns The tags with no `/` in their names, most used first.
 */
export const flatTags = (tags: readonly FlatTag[]): readonly FlatTag[] =>
  tags
    .filter((tag) => tag.name !== '' && !tag.name.includes('/'))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name));

/**
 * The namespaces the workspace already uses.
 *
 * A proposal that reuses one is worth more than a new synonym, so the agent is told
 * which words the user has already chosen (`F-OE-010`).
 *
 * @param tags - The vocabulary, with counts.
 * @returns The top-level names, once each, alphabetically.
 */
export const usedNamespaces = (tags: readonly FlatTag[]): readonly string[] => [
  ...new Set(
    tags
      .filter((tag) => tag.name.includes('/'))
      .map((tag) => tag.name.split('/')[0]?.trim() ?? '')
      .filter((name) => name !== ''),
  ),
].sort((left, right) => left.localeCompare(right));

/**
 * Reads the groups an agent proposed.
 *
 * A group is kept when it names at least two tags that were sent and gives a name
 * that normalises to something a file could carry; a name with a `/` in it is dropped
 * because a group is *one* level — `读书/技术` is the write, not the proposal.
 *
 * @param answer - What the agent answered.
 * @param knownTags - The flat tags that were sent.
 * @returns The proposals that can be acted on, in the agent's order.
 */
export const parseTagGroupProposals = (
  answer: string,
  knownTags: Iterable<string>,
): readonly TagGroupProposal[] =>
  readGroupAnswer(answer, {
    key: 'groups',
    knownIds: knownTags,
    maxGroups: MAX_TAG_GROUPS,
  }).flatMap((group): readonly TagGroupProposal[] => {
    const name = tagNameFrom(group.name);
    return name === '' || name.includes('/') ? [] : [{ name, tags: group.ids, why: group.why }];
  });

/**
 * The renames a group would perform.
 *
 * One rule, in one place: a tag that ends up under a namespace it is already inside
 * is left alone, and a tag that would be renamed to itself is not a rename. The
 * caller writes these through the ordinary path, so accepting a proposal is one
 * action and one `Cmd+Z` (`ADR-0016`).
 *
 * @param proposal - The group the user accepted.
 * @returns Pairs of `from` and `to`, in the group's own order.
 */
export const groupRenames = (
  proposal: TagGroupProposal,
): readonly { readonly from: string; readonly to: string }[] =>
  proposal.tags
    .map((tag) => ({ from: tag, to: `${proposal.name}/${tag}` }))
    .filter(
      (rename) =>
        rename.from !== rename.to && !rename.from.startsWith(`${proposal.name}/`),
    );
