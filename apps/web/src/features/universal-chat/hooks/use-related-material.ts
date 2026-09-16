/**
 * Material the workspace holds that the agent thinks belongs with what is on
 * screen (`F-IA-005`, `ADR-0038`).
 *
 * The deterministic half already exists: the chat reduces a question to terms and
 * searches (`useWorkspaceRetrieval`). What it cannot do is tell the difference
 * between a document that shares a word and one that is about the same thing —
 * and that is the whole question while writing, when the material you need is the
 * note you wrote six weeks ago and have since forgotten.
 *
 * So the two halves are split the way every other use of a model in this product
 * is (`ADR-0008`, `ADR-0036`): **the program finds the candidates and the agent
 * only chooses among them**. It never sees the whole workspace, it can only name
 * ids that were sent, and the material itself is taken from the documents the
 * program sent — never from the answer.
 */

import { useMemo, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import {
  suggestRelatedPrompt,
  type RelatedCandidate,
} from '@/ai/prompts/suggest-related-prompt';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { parseRelatedSuggestions } from '../model/related-suggestions';
import { useWorkspaceRetrieval } from './use-workspace-retrieval';

/** One document the agent picked out, with the material itself. */
export interface RelatedMaterialItem {
  /** Why the agent thinks it belongs, in its own words. */
  readonly why: string;
  /** The document, as the chat would send it. */
  readonly source: WorkspaceAnswerSource;
}

/** Finding what else belongs with what is on screen. */
export interface RelatedMaterial {
  /** Whether a question is in flight. */
  readonly isAsking: boolean;
  /** What came back, or `null` before anything was asked. */
  readonly items: readonly RelatedMaterialItem[] | null;
  /** Whether the agent was asked and had nothing to add. */
  readonly isEmpty: boolean;
  /**
   * Asks what else belongs with this material.
   * @param subject - What is on screen: a note, or the attached material.
   */
  readonly find: (subject: {
    readonly title: string;
    readonly excerpt: string;
    /** Reference of the document itself, so it is not offered as related to itself. */
    readonly exclude?: readonly string[];
  }) => Promise<void>;
  /** Forgets the last answer. */
  readonly clear: () => void;
}

/** How much of a document is used to search for things like it. */
const SEARCH_EXCERPT_LIMIT = 300;

/** How much of a candidate is shown to the agent. */
const CANDIDATE_EXCERPT_LIMIT = 400;

/**
 * Finds material related to what the user is looking at.
 *
 * @returns The suggestions, and the way to ask for them.
 */
export const useRelatedMaterial = (): RelatedMaterial => {
  const ai = useAiAssist();
  const retrieve = useWorkspaceRetrieval();
  const [isAsking, setIsAsking] = useState(false);
  const [items, setItems] = useState<readonly RelatedMaterialItem[] | null>(null);

  const find = useMemoizedFn(
    async (subject: {
      readonly title: string;
      readonly excerpt: string;
      readonly exclude?: readonly string[];
    }) => {
      setIsAsking(true);
      setItems(null);
      try {
        const question = `${subject.title} ${subject.excerpt.slice(0, SEARCH_EXCERPT_LIMIT)}`.trim();
        if (question === '') {
          setItems([]);
          return;
        }

        const exclude = new Set(subject.exclude ?? []);
        /*
         * Only documents with a reference are candidates: a suggestion has to be
         * something the user can open and the chat can send, and material with no
         * address would be a chip that goes nowhere.
         */
        const found = (await retrieve(question)).filter(
          (source) =>
            source.reference !== undefined &&
            source.reference !== '' &&
            !exclude.has(source.reference),
        );
        const candidates: RelatedCandidate[] = found.map((source) => ({
          id: source.reference as string,
          label: source.label,
          day: source.day,
          excerpt: source.text.slice(0, CANDIDATE_EXCERPT_LIMIT),
        }));
        if (candidates.length === 0) {
          setItems([]);
          return;
        }

        const answer = await ai.run(
          suggestRelatedPrompt.build({
            subject: { title: subject.title, excerpt: subject.excerpt },
            candidates,
          }),
        );
        if (answer === null) {
          return;
        }

        const byId = new Map(found.map((source) => [source.reference as string, source]));
        setItems(
          parseRelatedSuggestions(
            answer.text,
            candidates.map((candidate) => candidate.id),
          ).flatMap((suggestion) => {
            const source = byId.get(suggestion.id);
            return source === undefined ? [] : [{ why: suggestion.why, source }];
          }),
        );
      } finally {
        setIsAsking(false);
      }
    },
  );

  const clear = useMemoizedFn(() => setItems(null));

  /*
   * Memoised because the panel watches it to drop brought material when the page
   * changes: an object rebuilt on every render would make that effect run every
   * render, and clearing state from an effect that always runs is a loop.
   */
  return useMemo(
    () => ({ isAsking, items, isEmpty: items !== null && items.length === 0, find, clear }),
    [isAsking, items, find, clear],
  );
};
