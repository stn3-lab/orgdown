import { useRef, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import {
  workspaceAnswerPrompt,
  type WorkspaceAnswerSource,
} from '@/ai/prompts/workspace-answer-prompt';
import { reviewPrompt, type ReviewEntry } from '@/ai/prompts/review-prompt';
import type { AgentAnswer } from '@/shared/api/agent-bridge';
import { searchTermsOf } from '@/shared/lib/text/search-terms';
import { followUpMaterial } from '../model/follow-up-material';

/** An answer, and what it was based on. */
export interface WorkspaceAnswer {
  /** What this is: the question that was asked, or the range reviewed. */
  readonly title: string;
  /** What a note made from it would be called. */
  readonly noteTitle: string;
  /** What the agent said. */
  readonly text: string;
  /** The documents that were sent, in the order the answer cites them. */
  readonly sources: readonly WorkspaceAnswerSource[];
  /** The question as typed, or the period a review covered. */
  readonly question: string;
}

/** What the interface can ask the workspace. */
export interface WorkspaceAnswerState {
  /**
   * The exchange so far, oldest first.
   *
   * A question about a workspace is rarely answered by one paragraph: "那第二点
   * 呢？" is the normal next move, and retyping the first question to ask it is
   * the interface's fault rather than the user's.
   */
  readonly turns: readonly WorkspaceAnswer[];
  /** The latest exchange, or `null` when nothing has been asked. */
  readonly answer: WorkspaceAnswer | null;
  /** Whether a question is being answered. */
  readonly isAsking: boolean;
  /**
   * Asks a question about the documents a search found (`F-IA-003`).
   * @param question - What the user asked.
   * @param sources - The material to answer from.
   * @param options - `extend` keeps the exchange so far and adds to it, which is
   *   what a conversation does; the default replaces it, which is what a search
   *   box does (`ADR-0040`).
   */
  readonly ask: (
    question: string,
    sources: readonly WorkspaceAnswerSource[],
    options?: {
      readonly extend?: boolean;
      /**
       * Where that material came from (`B5`, `ADR-0177`).
       *
       * `given` — the caller brought it: the results of the query on screen, or
       * material the user attached. `found` — the program retrieved it for this
       * question. A follow-up searches for itself only over material that was
       * found; what the user chose by hand is the conversation's material, and a
       * word that happens to appear somewhere else must not push it out.
       *
       * Defaults to `given`, which is the conservative reading and what every
       * caller did before this option existed.
       */
      readonly material?: 'found' | 'given';
    },
  ) => Promise<void>;
  /**
   * Asks a follow-up (`F-IA-003`, `B5`).
   *
   * A follow-up that **names** something is a question the first retrieval never
   * answered, so it searches for its own material when the hook was given a
   * retriever and the conversation's material was found rather than handed over
   * (`ADR-0177`). What it finds leads the material; what the conversation had
   * follows. A follow-up like "那第二点呢" has nothing to search with, and keeps
   * the material as it was.
   *
   * @param question - What the user asked next.
   */
  readonly followUp: (question: string) => Promise<void>;
  /**
   * Writes a review of a period from its entries.
   *
   * @param period - What the range is called on screen, e.g. `本周`.
   * @param entries - The entries in it.
   * @param neighbours - Documents next to them but **not** in the period, offered
   *   so a review can pick up a thread it would otherwise have missed
   *   (`F-LR-003` US3.5).
   */
  readonly review: (
    period: string,
    entries: readonly ReviewEntry[],
    neighbours?: readonly ReviewEntry[],
  ) => Promise<void>;
  /** Forgets the answer, e.g. when the query changes. */
  readonly clear: () => void;
  /**
   * Puts a stored exchange back on screen (`F-IA-009`).
   *
   * The dock keeps its conversation beside the workspace (`ADR-0009`), so
   * reopening the window reopens the conversation. The journal's search box does
   * not use this: an answer there belongs to the query that found it, and
   * restoring one under a different query would be a claim the search never made.
   *
   * @param turns - The exchange, oldest first.
   */
  readonly restore: (turns: readonly WorkspaceAnswer[]) => void;
}

/** How a follow-up is answered. */
export interface WorkspaceAnswerOptions {
  /**
   * Finds material for a follow-up that names something (`B5`, `ADR-0177`).
   *
   * Left out, a follow-up keeps the material it was answered from — which is
   * what the search box does, because an answer there belongs to the query that
   * found it and a second question about something else is a second search.
   *
   * @param question - What the user asked next.
   * @returns The documents to answer it from, in the order they should be read.
   */
  readonly retrieve?:
    | ((question: string) => Promise<readonly WorkspaceAnswerSource[]>)
    | undefined;
}

/**
 * Asks the user's own agent a question about their workspace (`F-IA-003`).
 *
 * Four properties are deliberate. It is **asked for**, never automatic: the
 * answer costs a request and reads the material. It sends **only what the
 * search retrieved**, so the agent sees what the user can see — nothing is
 * cited that is not listed on screen. A follow-up that **names** something
 * searches for its own material when a retriever was given (`B5`, `ADR-0177`),
 * because a conversation moves on; one that names nothing keeps what it has.
 * And nothing is **stored** by this hook: the exchange lives while the card is on
 * screen, and keeping it is a decision the user makes by pressing "存成笔记"
 * (the dock keeps its own copy of it, `ADR-0040`).
 *
 * @param run - Runs a prompt through the local agent bridge (`ADR-0008`).
 * @param options - How a follow-up finds its own material. Nothing is searched
 *   without a retriever, which is what the search box wants: an answer there
 *   belongs to the query that found it.
 * @returns The answer state and its action.
 */
export const useWorkspaceAnswer = (
  run: (prompt: string) => Promise<AgentAnswer | null>,
  options: WorkspaceAnswerOptions = {},
): WorkspaceAnswerState => {
  const [turns, setTurns] = useState<readonly WorkspaceAnswer[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  /**
   * Whether the last question's material was retrieved rather than handed over.
   *
   * A ref, not state: nothing is drawn from it, and a re-render that changed
   * what a follow-up does would be a follow-up that depends on the render.
   */
  const wasFound = useRef(false);

  /**
   * Runs one prompt and shows what came back.
   *
   * Both entrances share it because they differ only in the wording: a question
   * is one prompt, a review is another, and what the interface does with the
   * answer — show it with its sources — is the same.
   */
  const produce = useMemoizedFn(
    async (
      title: string,
      noteTitle: string,
      question: string,
      sources: readonly WorkspaceAnswerSource[],
      build: () => string,
      /** Whether this extends the exchange or starts a new one. */
      extend: boolean,
    ): Promise<void> => {
      setIsAsking(true);
      try {
        const result = await run(build());
        if (result === null) {
          /*
           * The runner reports its own failures — "no agent is installed" comes
           * from the bridge, which is the only part that knows — so there is
           * nothing to add here and a second message would bury it.
           */
          return;
        }
        const turn = { title, noteTitle, question, text: result.text, sources };
        setTurns((previous) => (extend ? [...previous, turn] : [turn]));
      } finally {
        setIsAsking(false);
      }
    },
  );

  const ask = useMemoizedFn(
    async (
      question: string,
      sources: readonly WorkspaceAnswerSource[],
      options: {
        readonly extend?: boolean;
        readonly material?: 'found' | 'given';
      } = {},
    ) => {
      const trimmed = question.trim();
      if (trimmed === '') {
        return;
      }
      await produce(
        `问：${trimmed}`,
        trimmed,
        trimmed,
        sources,
        () => workspaceAnswerPrompt.build({ question: trimmed, sources }),
        options.extend === true,
      );
      wasFound.current = options.material === 'found';
    },
  );

  const followUp = useMemoizedFn(async (question: string) => {
    const trimmed = question.trim();
    const material = turns.at(-1);
    if (trimmed === '' || material === undefined) {
      return;
    }

    /*
     * A follow-up that names something searches for it (`B5`): the conversation
     * has moved on, and the documents that answer the new question are not the
     * documents that answered the first one. A follow-up that only asks — 「为什么？」
     * — has no words to search with at all, and keeps what it has
     * (`shared/lib/text/search-terms.ts`). The in-between case, 「那第二点呢」,
     * *does* reduce to words (「第二」「二点」), which is why the search is bounded
     * rather than guessed at: see `followUpMaterial` (`ADR-0177`).
     */
    const retrieve = options.retrieve;
    const found =
      retrieve !== undefined && wasFound.current && searchTermsOf(trimmed).length > 0
        ? await retrieve(trimmed)
        : [];
    const sources = followUpMaterial(found, material.sources);

    await produce(
      `追问：${trimmed}`,
      trimmed,
      trimmed,
      sources,
      () =>
        workspaceAnswerPrompt.build({
          question: trimmed,
          sources,
          history: turns.map((turn) => ({ question: turn.question, answer: turn.text })),
        }),
      true,
    );
  });

  const review = useMemoizedFn(
    async (
      period: string,
      entries: readonly ReviewEntry[],
      neighbours: readonly ReviewEntry[] = [],
    ) => {
      if (entries.length === 0) {
        return;
      }
      const toSource = (entry: ReviewEntry, related: boolean) => ({
        ...(entry.reference === undefined ? {} : { reference: entry.reference }),
        label: entry.text.split('\n')[0] ?? '',
        day: entry.day,
        text: entry.text,
        ...(related ? { related: true } : {}),
      });
      /*
       * The period's entries come first and keep their numbers: the prompt's
       * numbering and this list have to be the same list, or a citation in the
       * answer points at the wrong row.
       */
      const sources = [
        ...entries.map((entry) => toSource(entry, false)),
        ...neighbours.map((entry) => toSource(entry, true)),
      ];

      await produce(
        `回顾：${period}`,
        `${period}回顾`,
        period,
        sources,
        () => reviewPrompt.build({ period, entries, neighbours }),
        // A review is not a follow-up to whatever was on screen before it.
        false,
      );
    },
  );

  const clear = useMemoizedFn(() => {
    setTurns([]);
    wasFound.current = false;
  });

  const restore = useMemoizedFn((stored: readonly WorkspaceAnswer[]) => {
    setTurns([...stored]);
    /*
     * A restored conversation keeps what it has: its sources are on disk, and
     * "the program found this" is not one of the things a stored turn says
     * (`ADR-0040`). The conservative reading costs one search the user can ask
     * for by naming something in a new question.
     */
    wasFound.current = false;
  });

  return { turns, answer: turns.at(-1) ?? null, isAsking, ask, followUp, review, clear, restore };
};
