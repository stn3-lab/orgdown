/**
 * The 洞察 page's "worth going back to" list (`F-IA-005` US5).
 *
 * Two halves, split the way every use of a model in this product is
 * (`ADR-0008`, `ADR-0036`): **the program finds the candidates** — three rules
 * over facts the workspace already knows (`model/revisit.ts`) — and **the agent
 * only chooses among them**, adding one sentence about why today. It never sees
 * the whole workspace, it can only name ids that were sent, and the documents
 * themselves are taken from what was sent.
 *
 * The rules' own answer is shown *before* anything is asked, so the section is
 * useful with no agent installed at all: the button adds judgement, it is not
 * the price of admission.
 *
 * Since `ADR-0166` the judgement **outlives the page**: it is written beside the
 * workspace (`.orgdown/revisits.json`), read back on the next visit, and dated,
 * so opening the section again costs nothing and says when it was decided. Only
 * documents the rules still find are shown from it — a card whose reason no
 * longer holds is a sentence about a workspace that has changed.
 */

import { useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import {
  MAX_REVISIT_CANDIDATES,
  revisitPrompt,
  type RevisitCandidateLine,
} from '@/ai/prompts/revisit-prompt';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import type { StoragePort } from '@/shared/lib/storage';
import { describeRevisit, type RevisitCandidate } from '../model/revisit';
import { parseRevisitPicks } from '../model/revisit-picks';
import { readStoredRevisits, writeStoredRevisits } from '../model/revisit-store';

/** One document on the list, with whatever anybody has said about it. */
export interface RevisitItem {
  readonly candidate: RevisitCandidate;
  /** The agent's sentence, or `''` while the list is still the rules' own. */
  readonly why: string;
}

/** The list, and the way to ask for a second opinion. */
export interface Revisits {
  /** Whether the agent is thinking. */
  readonly isAsking: boolean;
  /** Whether the list is the agent's answer rather than the rules'. */
  readonly isPicked: boolean;
  readonly items: readonly RevisitItem[];
  /** Whether there is nothing to show, from either half. */
  readonly isEmpty: boolean;
  /** Which agent answered, or `null` before one has. */
  readonly agent: string | null;
  /**
   * When that answer was made, as an ISO moment, or `null`.
   *
   * A judgement is dated because it is about a workspace that keeps being
   * written in: "worth a look" said three weeks ago is a different claim from
   * the same sentence said this morning (`ADR-0166`).
   */
  readonly pickedAt: string | null;
  /** Why the last ask failed, or `null`; the bridge knows, the page cannot. */
  readonly error: string | null;
  /** Asks the agent to choose among the candidates. */
  readonly ask: () => Promise<void>;
}

/**
 * How many the rules show on their own.
 *
 * Three, because the section is a nudge and not a queue: the agent may show up
 * to five once it has an opinion, and a page that opens with ten rows has
 * already become a list to work through.
 */
export const SHOWN_BEFORE_AGENT = 3;

/**
 * Finds what is worth going back to, and asks the agent to choose.
 *
 * @param candidates - The rules' answer, strongest first.
 * @param today - Local day, for the request's own sentence.
 * @param storage - Workspace carrier, where the judgement is kept.
 * @returns The list, and the action that asks for judgement.
 */
export const useRevisits = (
  candidates: readonly RevisitCandidate[],
  today: string,
  storage: StoragePort,
): Revisits => {
  const ai = useAiAssist();
  /** How many this workspace wants to be shown (`F-IA-005` AC32). */
  const limit = useInsightLimit('revisits');
  const [picks, setPicks] = useState<readonly RevisitItem[] | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  /** When the answer on screen was made. */
  const [pickedAt, setPickedAt] = useState<string | null>(null);

  /*
   * What a previous visit left behind. Read once per carrier, and never asked
   * for: the whole point is that the judgement is already there (`ADR-0166`).
   */
  const { data: remembered } = useRequest(
    () => readStoredRevisits(storage, { now: new Date() }),
    { refreshDeps: [storage] },
  );

  const ask = useMemoizedFn(async () => {
    const lines: RevisitCandidateLine[] = candidates
      .slice(0, MAX_REVISIT_CANDIDATES)
      .map((candidate) => ({
        id: candidate.material.key,
        title: candidate.material.title,
        kind: candidate.material.kind,
        day: candidate.material.day,
        ageDays: candidate.ageDays,
        reason: describeRevisit(candidate),
        snippet: candidate.material.snippet,
      }));
    if (lines.length === 0) {
      return;
    }

    const answer = await ai.run(revisitPrompt.build({ today, candidates: lines, limit }));
    if (answer === null) {
      // `ai.error` says what to do about it, the way every other failure does.
      return;
    }

    const byId = new Map(candidates.map((candidate) => [candidate.material.key, candidate]));
    const at = new Date().toISOString();
    const chosen = parseRevisitPicks(
      answer.text,
      lines.map((line) => line.id),
      limit,
    ).flatMap((pick): readonly RevisitItem[] => {
      const candidate = byId.get(pick.id);
      return candidate === undefined ? [] : [{ candidate, why: pick.why }];
    });
    setAgent(answer.agent);
    setPickedAt(at);
    setPicks(chosen);

    /*
     * The answer is kept, so the next visit does not pay for it again. A file
     * that cannot be written is not worth an error message where the list is:
     * the judgement is on screen either way, and the worst it costs is one more
     * question next time.
     */
    void writeStoredRevisits(storage, {
      at,
      agent: answer.agent,
      picks: chosen.map((item) => ({ id: item.candidate.material.key, why: item.why })),
    }).catch(() => undefined);
  });

  /**
   * The judgement to show: this visit's, else the remembered one — but only for
   * documents the rules still find (`ADR-0166`).
   */
  const answered = useMemo(() => {
    if (picks !== null) {
      return { items: picks, agent, at: pickedAt };
    }
    if (remembered === undefined || remembered === null) {
      return null;
    }
    const byId = new Map(candidates.map((candidate) => [candidate.material.key, candidate]));
    const items = remembered.picks.flatMap((pick): readonly RevisitItem[] => {
      const candidate = byId.get(pick.id);
      return candidate === undefined ? [] : [{ candidate, why: pick.why }];
    });
    return items.length === 0
      ? null
      : { items, agent: remembered.agent, at: remembered.at };
  }, [picks, pickedAt, agent, remembered, candidates]);

  const items = useMemo(
    () =>
      (
        answered?.items ??
        candidates
          .slice(0, SHOWN_BEFORE_AGENT)
          .map((candidate): RevisitItem => ({ candidate, why: '' }))
      ).slice(0, limit),
    [answered, candidates, limit],
  );

  return useMemo(
    () => ({
      isAsking: ai.isRunning,
      isPicked: answered !== null,
      items,
      isEmpty: items.length === 0,
      agent: answered?.agent ?? null,
      pickedAt: answered?.at ?? null,
      error: ai.error,
      ask,
    }),
    [ai.isRunning, ai.error, answered, items, ask],
  );
};
