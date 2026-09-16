/**
 * The note page's "you have done this before" list (`F-IA-005` US4).
 *
 * The same split as the other two halves of this feature (`ADR-0070`,
 * `ADR-0071`): **the program finds the candidates** — old documents connected to
 * this one by a tag or a reference the user made (`model/old-knowledge.ts`) —
 * and **the agent says which of them the new work needs, and how they connect**.
 * Nothing is written; citing one into the note is a button the user presses, and
 * the page writes it through the ordinary undoable edit.
 */

import { useMemo, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import {
  MAX_OLD_CANDIDATES,
  oldKnowledgePrompt,
  type OldKnowledgeLine,
} from '@/ai/prompts/old-knowledge-prompt';
import { readIdAnswer } from '@/shared/lib/ai/id-answer';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import type { OldKnowledge } from '../model/old-knowledge';

/** One old document, with whatever anybody has said about it. */
export interface OldKnowledgeItem {
  readonly knowledge: OldKnowledge;
  /** The agent's sentence about what connects them, or `''` before it answers. */
  readonly why: string;
}

/** The list, and the way to ask which of it is still useful. */
export interface OldKnowledgeList {
  readonly isAsking: boolean;
  /** Whether the list is the agent's answer rather than the graph's. */
  readonly isPicked: boolean;
  readonly items: readonly OldKnowledgeItem[];
  /** Whether there is nothing to show, from either half. */
  readonly isEmpty: boolean;
  /** Which agent answered, or `null` before one has. */
  readonly agent: string | null;
  /** Why the last ask failed, or `null`. */
  readonly error: string | null;
  readonly ask: () => Promise<void>;
}

/**
 * How many the graph shows on its own.
 *
 * Three, like the other two lists: this is a reminder, and a reminder of five
 * things is a reading list.
 */
export const SHOWN_BEFORE_AGENT = 3;

/**
 * Finds the old notes a new one should know about, and asks which still count.
 *
 * @param candidates - The graph's answer, strongest connection first.
 * @param subject - What is being written: the note's title and its opening.
 * @param today - Local day, for the request's own sentence.
 * @returns The list, and the action that asks for judgement.
 */
export const useOldKnowledge = (
  candidates: readonly OldKnowledge[],
  subject: { readonly title: string; readonly excerpt: string },
  today: string,
): OldKnowledgeList => {
  const ai = useAiAssist();
  /** How many this workspace wants to be offered (`F-IA-005` AC32). */
  const limit = useInsightLimit('oldKnowledge');
  const [items, setItems] = useState<readonly OldKnowledgeItem[] | null>(null);
  const [agent, setAgent] = useState<string | null>(null);

  const ask = useMemoizedFn(async () => {
    const lines: OldKnowledgeLine[] = candidates.slice(0, MAX_OLD_CANDIDATES).map((candidate) => ({
      id: candidate.document.key,
      title: candidate.document.title,
      day: candidate.document.day,
      ageDays: candidate.ageDays,
      reason: candidate.reason,
      excerpt: candidate.document.snippet,
    }));
    if (lines.length === 0) {
      return;
    }

    const answer = await ai.run(oldKnowledgePrompt.build({ subject, today, candidates: lines, limit }));
    if (answer === null) {
      return;
    }

    const byKey = new Map(candidates.map((candidate) => [candidate.document.key, candidate]));
    setAgent(answer.agent);
    setItems(
      readIdAnswer(answer.text, { key: 'useful', knownIds: lines.map((line) => line.id), limit })
        .flatMap((entry): readonly OldKnowledgeItem[] => {
          const knowledge = byKey.get(entry.id);
          return knowledge === undefined ? [] : [{ knowledge, why: entry.why }];
        }),
    );
  });

  const shown = useMemo(
    () =>
      (
        items ??
        candidates
          .slice(0, SHOWN_BEFORE_AGENT)
          .map((knowledge): OldKnowledgeItem => ({ knowledge, why: '' }))
      ).slice(0, limit),
    [items, candidates, limit],
  );

  return useMemo(
    () => ({
      isAsking: ai.isRunning,
      isPicked: items !== null,
      items: shown,
      isEmpty: shown.length === 0,
      agent,
      error: ai.error,
      ask,
    }),
    [ai.isRunning, ai.error, items, shown, agent, ask],
  );
};
