import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { rankResultsPrompt } from '@/ai/prompts/rank-results-prompt';
import type { AgentAnswer } from '@/shared/api/agent-bridge';
import { applyRanking, parseRanking } from '../model/parse-ranking';

/** One document the search found, as the ranking needs to see it. */
export interface RankingCandidate {
  /** `note:<slug>` or `journal:<id>` — the same namespacing the graph uses. */
  readonly key: string;
  /** Note title, or the first line of an entry. */
  readonly title: string;
  /** The line that matched. */
  readonly snippet: string;
}

/** A ranked row: which candidate, and why it is there. */
export interface RankedRow {
  readonly key: string;
  /** The agent's one-line reason, or `''` when it gave none. */
  readonly reason: string;
}

/** The relevance order of the current search (`F-IA-003`). */
export interface ResultRanking {
  /** Whether a ranking is in flight. */
  readonly isRanking: boolean;
  /**
   * The order to show, or an empty list when the scan's own order stands.
   *
   * Empty means "not ranked" rather than "nothing found": the page treats both
   * the absence of a ranking and a ranking that found nothing relevant the same
   * way, which is what keeps the scan's order available as the honest fallback.
   */
  readonly rows: readonly RankedRow[];
  /** Which agent answered, so the page can say. */
  readonly agent: string | null;
  /** Asks for a ranking of these candidates. */
  readonly rank: (query: string, candidates: readonly RankingCandidate[]) => void;
  /** Drops the ranking and goes back to the scan's order. */
  readonly clear: () => void;
}

/** Options for {@link useResultRanking}. */
export interface ResultRankingOptions {
  /** Runs a prompt through the user's own local agent. */
  readonly run: (prompt: string) => Promise<AgentAnswer | null>;
}

/**
 * Orders a search's hits by relevance, through the user's own agent.
 *
 * The scan answers "which documents contain these words"; this answers "which
 * of them are about it". Both are needed: the scan is the only thing that can
 * look at a whole workspace for nothing, and the agent is the only thing that
 * can tell a passing mention from an answer.
 *
 * Nothing disappears: candidates the agent did not mention keep their place
 * after the ranked ones (`parse-ranking`).
 *
 * @param options - Agent runner.
 * @returns The ranking, or the absence of one.
 */
export const useResultRanking = ({ run }: ResultRankingOptions): ResultRanking => {
  const [isRanking, setIsRanking] = useState(false);
  const [rows, setRows] = useState<readonly RankedRow[]>([]);
  const [agent, setAgent] = useState<string | null>(null);

  const clear = useMemoizedFn(() => {
    setRows([]);
    setAgent(null);
  });

  const rank = useMemoizedFn(async (query: string, candidates: readonly RankingCandidate[]) => {
    const trimmed = query.trim();
    if (trimmed === '' || candidates.length === 0) {
      return;
    }

    setIsRanking(true);
    const answer = await run(
      rankResultsPrompt.build({
        query: trimmed,
        candidates: candidates.map((candidate, index) => ({
          n: index + 1,
          title: candidate.title,
          snippet: candidate.snippet,
        })),
      }),
    );
    setIsRanking(false);
    if (answer === null) {
      // The bridge explains its own failures through its own error state.
      return;
    }

    const parsed = parseRanking(answer.text, candidates.length);
    if (parsed.length === 0) {
      // Either the agent found nothing relevant or it did not answer in the
      // shape we asked for; both mean the scan's order stands.
      clear();
      return;
    }

    setAgent(answer.agent);
    setRows(
      applyRanking(candidates, parsed).map((candidate) => ({
        key: candidate.key,
        reason: parsed.find((row) => candidates[row.index]?.key === candidate.key)?.reason ?? '',
      })),
    );
  });

  return {
    isRanking,
    rows,
    agent,
    rank: (query, candidates) => {
      void rank(query, candidates);
    },
    clear,
  };
};
