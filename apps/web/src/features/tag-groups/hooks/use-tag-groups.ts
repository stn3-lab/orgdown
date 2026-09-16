/**
 * Asking the agent to look at the flat tags (`F-IA-002` US5, `F-OE-010`).
 *
 * The split this product uses everywhere (`ADR-0008`, `ADR-0036`, `ADR-0087`): the
 * **program** says which tags have no namespace and how much is behind each, the
 * **agent** reads that and says what belongs together, and the **user's hand**
 * writes it — a proposal becomes a rename only when the button on the card is
 * pressed.
 *
 * Nothing is written here, and nothing is cached: the page asks when somebody asks
 * it to.
 */

import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { tagGroupsPrompt, type GroupableTag } from '@/ai/prompts/tag-groups-prompt';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import {
  flatTags,
  parseTagGroupProposals,
  usedNamespaces,
  type FlatTag,
  type TagGroupProposal,
} from '../model/tag-groups';

/** The tags worth grouping, and the way to ask what they could be grouped under. */
export interface TagGroups {
  /** Whether there is anything to ask about: two flat tags or more. */
  readonly canAsk: boolean;
  readonly isAsking: boolean;
  /** What the agent proposed, or `null` before anybody asked. */
  readonly proposals: readonly TagGroupProposal[] | null;
  /** Which agent answered, or `null` before one has. */
  readonly agent: string | null;
  /** Why the last ask failed, or `null`. */
  readonly error: string | null;
  readonly ask: () => Promise<void>;
}

/**
 * Asks the local agent to suggest namespaces for the flat tags.
 *
 * @param tags - The vocabulary, with counts.
 * @returns The proposals, and the action that asks for them.
 */
export const useTagGroups = (tags: readonly FlatTag[]): TagGroups => {
  const ai = useAiAssist();
  const [proposals, setProposals] = useState<readonly TagGroupProposal[] | null>(null);
  const [agent, setAgent] = useState<string | null>(null);

  const flat = flatTags(tags);

  const ask = useMemoizedFn(async () => {
    if (flat.length < 2) {
      return;
    }

    const lines: GroupableTag[] = flat.map((tag) => ({ name: tag.name, count: tag.count }));
    const answer = await ai.run(
      tagGroupsPrompt.build({ tags: lines, namespaces: usedNamespaces(tags) }),
    );
    if (answer === null) {
      return;
    }

    setAgent(answer.agent);
    setProposals(
      parseTagGroupProposals(
        answer.text,
        lines.map((line) => line.name),
      ),
    );
  });

  return {
    canAsk: flat.length >= 2,
    isAsking: ai.isRunning,
    proposals,
    agent,
    error: ai.error,
    ask,
  };
};
