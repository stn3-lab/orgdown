import { useEffect, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { searchByMeaningPrompt } from '@/ai/prompts/search-by-meaning-prompt';
import type { AgentAnswer } from '@/shared/api/agent-bridge';
import { parseRanking } from '../model/parse-ranking';

/** One document the index can offer, as the prompt needs to see it. */
export interface MeaningCandidate {
  /** `note:<slug>` or `journal:<id>` — the same namespacing the graph uses. */
  readonly key: string;
  /** Note title, or the first line of an entry. */
  readonly title: string;
  /** Its opening, cut to fit a prompt. */
  readonly snippet: string;
}

/** One document the agent kept, and why. */
export interface MeaningRow {
  readonly key: string;
  readonly title: string;
  readonly snippet: string;
  /** The agent's one-line reason, or `''` when it gave none. */
  readonly reason: string;
}

/** What a search by meaning is doing, or what it found. */
export interface MeaningSearch {
  /** Whether the agent is being asked right now. */
  readonly isSearching: boolean;
  /** What it kept, in its own order; empty when there is nothing to show. */
  readonly rows: readonly MeaningRow[];
  /** Which agent answered, so the page can say. */
  readonly agent: string | null;
  /**
   * When that answer was made, as an ISO moment, or `null`.
   *
   * A remembered answer is dated because it is about a workspace that keeps
   * being written in (`ADR-0170`) — the same sentence about the same two
   * documents means something different a month later.
   */
  readonly at: string | null;
  /** How many documents were shown to it — the size of the part that was read. */
  readonly readCount: number;
  /** Asks the agent which of these documents mean the same thing. */
  readonly find: (query: string, candidates: readonly MeaningCandidate[]) => void;
  /** Drops the answer. */
  readonly clear: () => void;
}

/**
 * Where an answer is kept (`ADR-0170`).
 *
 * Injected rather than reached for: this hook asks the agent and shows what came
 * back, and reading a workspace is the page's business — the same split that
 * keeps the prompt-building here and the index call there. With no memory the
 * hook behaves exactly as it did before, which is what the search page wants:
 * a query is not a subject worth remembering.
 */
export interface MeaningMemory {
  /** What this subject was told last time, already resolved, or `null`. */
  readonly read: () => Promise<{
    readonly at: string;
    readonly agent: string;
    /** How many documents it was told about, at the time. */
    readonly readCount: number;
    readonly rows: readonly MeaningRow[];
  } | null>;
  /** Remembers an answer, for the next visit. */
  readonly write: (answer: {
    readonly at: string;
    readonly agent: string;
    readonly readCount: number;
    readonly rows: readonly MeaningRow[];
  }) => Promise<void>;
  /** Forgets it, because the user cleared the list. */
  readonly forget: () => Promise<void>;
}

/** Options for {@link useMeaningSearch}. */
export interface MeaningSearchOptions {
  /** Runs a prompt through the user's own local agent. */
  readonly run: (prompt: string) => Promise<AgentAnswer | null>;
  /** Where the answer is kept, when it is worth keeping (`ADR-0170`). */
  readonly memory?: MeaningMemory | undefined;
}

/**
 * Finds documents by meaning, when no word matched (`F-IA-003`).
 *
 * The substring scan is the only thing that can look at a whole workspace for
 * nothing, and it can only find documents that spell what was asked. When it
 * finds *none*, this hands the workspace index to the user's own agent and asks
 * the question a scan cannot: which of these is about it?
 *
 * Two things it deliberately does not do, both of them differences from the
 * relevance ranking it shares an answer format with:
 *
 * * **a document the agent did not mention is not shown.** The candidates here
 *   are the whole workspace, so "unranked" cannot mean "append the rest" — that
 *   would list everything.
 * * **nothing is written.** This finds; the writer stays the user
 *   (`ADR-0036`).
 *
 * @param options - Agent runner.
 * @returns The answer, or the absence of one.
 */
export const useMeaningSearch = ({ run, memory }: MeaningSearchOptions): MeaningSearch => {
  const [isSearching, setIsSearching] = useState(false);
  const [rows, setRows] = useState<readonly MeaningRow[]>([]);
  const [agent, setAgent] = useState<string | null>(null);
  const [readCount, setReadCount] = useState(0);
  const [at, setAt] = useState<string | null>(null);

  /*
   * What a previous visit left behind is read **before** anything is asked: the
   * whole point is that the answer is already there (`ADR-0170`). A failure to
   * read is silence rather than an error — the list simply starts empty, and the
   * button asks.
   */
  useEffect(() => {
    if (memory === undefined) {
      return undefined;
    }
    let cancelled = false;
    void memory.read().then((remembered) => {
      if (cancelled || remembered === null) {
        return;
      }
      setRows(remembered.rows);
      setAgent(remembered.agent);
      setAt(remembered.at);
      setReadCount(remembered.readCount);
    });
    return () => {
      cancelled = true;
    };
  }, [memory]);

  const clear = useMemoizedFn(() => {
    setRows([]);
    setAgent(null);
    setReadCount(0);
    setAt(null);
    /*
     * Clearing means "I am done with this answer": the next visit asks again
     * rather than restoring what was just dismissed.
     */
    void memory?.forget().catch(() => undefined);
  });

  const find = useMemoizedFn(async (query: string, candidates: readonly MeaningCandidate[]) => {
    const trimmed = query.trim();
    if (trimmed === '' || candidates.length === 0) {
      return;
    }

    setIsSearching(true);
    const answer = await run(
      searchByMeaningPrompt.build({
        query: trimmed,
        candidates: candidates.map((candidate, index) => ({
          n: index + 1,
          title: candidate.title,
          snippet: candidate.snippet,
        })),
      }),
    );
    setIsSearching(false);
    if (answer === null) {
      // The bridge explains its own failures through its own error state.
      return;
    }

    const parsed = parseRanking(answer.text, candidates.length);
    const foundAt = new Date().toISOString();
    setAgent(answer.agent);
    setAt(foundAt);
    setReadCount(candidates.length);
    const found = parsed.flatMap((row): MeaningRow[] => {
      const candidate = candidates[row.index];
      return candidate === undefined
        ? []
        : [
            {
              key: candidate.key,
              title: candidate.title,
              snippet: candidate.snippet,
              reason: row.reason,
            },
          ];
    });
    setRows(found);
    /*
     * The answer is kept so the next visit does not pay for it again. A write
     * that fails is not worth an error where the list is: the answer is on
     * screen either way, and the worst it costs is one more question.
     */
    void memory
      ?.write({ at: foundAt, agent: answer.agent, readCount: candidates.length, rows: found })
      .catch(() => undefined);
  });

  return {
    isSearching,
    rows,
    agent,
    at,
    readCount,
    find: (query, candidates) => {
      void find(query, candidates);
    },
    clear,
  };
};
