/**
 * The note page's "you may be missing a section" list (`F-IA-005` US3).
 *
 * The program compares structures — a heading the note's siblings share and it
 * does not (`model/content-gaps.ts`) — and the user's own agent decides which of
 * those absences actually matter, and phrases the section as something to write
 * (`ADR-0073`). Nothing is written here: adding a section or a task is a button
 * on the row, through the ordinary undoable edit.
 */

import { useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import {
  contentGapsPrompt,
  MAX_GAP_CANDIDATES,
  TOPIC_LIMIT,
  type GapCandidateLine,
} from '@/ai/prompts/content-gaps-prompt';
import { readIdAnswer } from '@/shared/lib/ai/id-answer';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import type { StoragePort } from '@/shared/lib/storage';
import type { TopicGap } from '../model/content-gaps';
import { readStoredGaps, rememberGaps } from '../model/gap-store';

/** One missing section, with whatever anybody has said about it. */
export interface GapItem {
  readonly gap: TopicGap;
  /** The topic the agent would write, or `null` while the list is the rule's. */
  readonly topic: string | null;
  /** Why it matters, in the agent's words, or `''`. */
  readonly why: string;
}

/** The list, and the way to ask which of it is worth filling. */
export interface ContentGaps {
  readonly isAsking: boolean;
  /** Whether the list is the agent's answer rather than the rule's. */
  readonly isPicked: boolean;
  readonly items: readonly GapItem[];
  readonly isEmpty: boolean;
  /** Which agent answered, or `null` before one has. */
  readonly agent: string | null;
  /**
   * When that judgement was made, as an ISO moment, or `null`.
   *
   * Dated for the same reason every judgement here is (`ADR-0166`,
   * `ADR-0174`): what a note is missing is a claim about a note that keeps being
   * written in.
   */
  readonly judgedAt: string | null;
  /** Why the last ask failed, or `null`. */
  readonly error: string | null;
  readonly ask: () => Promise<void>;
}

/**
 * Finds the sections the note's siblings share, and asks which to fill.
 *
 * @param gaps - The rule's answer, the best-supported first.
 * @param subject - What is being written: its title, its own headings, its opening.
 * @param storage - Workspace carrier, where the judgement is kept.
 * @returns The list, and the action that asks for a judgement.
 */
export const useContentGaps = (
  gaps: readonly TopicGap[],
  subject: {
    /** The note's slug, which is what a remembered judgement is keyed by. */
    readonly slug: string;
    readonly title: string;
    readonly headings: readonly string[];
    readonly excerpt: string;
  },
  storage: StoragePort,
): ContentGaps => {
  const ai = useAiAssist();
  /** How many this workspace wants to hear about (`F-IA-005` AC32). */
  const limit = useInsightLimit('gaps');
  const [items, setItems] = useState<readonly GapItem[] | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  /** When the judgement on screen was made. */
  const [judgedAt, setJudgedAt] = useState<string | null>(null);

  /*
   * What a previous visit left behind. Read once per carrier and per note, and
   * never asked for: the whole point is that the reading is already there
   * (`ADR-0174`).
   */
  const { data: remembered } = useRequest(
    () => readStoredGaps(storage, subject.slug, { now: new Date() }),
    { refreshDeps: [storage, subject.slug] },
  );

  const ask = useMemoizedFn(async () => {
    const lines: GapCandidateLine[] = gaps.slice(0, MAX_GAP_CANDIDATES).map((gap) => ({
      id: gap.title,
      evidence: gap.evidence.map((entry) => ({
        title: entry.document.title,
        day: entry.document.day,
        excerpt: entry.lines.join('\n'),
      })),
    }));
    if (lines.length === 0) {
      return;
    }

    const answer = await ai.run(contentGapsPrompt.build({ subject, candidates: lines, limit }));
    if (answer === null) {
      return;
    }

    const byTitle = new Map(gaps.map((gap) => [gap.title, gap]));
    const at = new Date().toISOString();
    /* Read once: the rows on screen and the rows written down are one answer. */
    const picked = readIdAnswer(answer.text, {
      key: 'gaps',
      knownIds: lines.map((line) => line.id),
      limit,
      fields: ['topic'],
    }).flatMap((entry): readonly { readonly id: string; readonly topic: string; readonly why: string }[] => {
      const topic = (entry.extra.topic ?? '').slice(0, TOPIC_LIMIT).trim();
      // A gap with nothing to write is not a suggestion: the topic is what the
      // row's buttons would put into the note.
      return topic === '' ? [] : [{ id: entry.id, topic, why: entry.why }];
    });
    setAgent(answer.agent);
    setJudgedAt(at);
    setItems(
      picked.flatMap((row): readonly GapItem[] => {
        const gap = byTitle.get(row.id);
        return gap === undefined ? [] : [{ gap, topic: row.topic, why: row.why }];
      }),
    );

    /*
     * The judgement is kept, so the next visit does not pay for it again. A file
     * that cannot be written is not worth an error message where the list is.
     */
    void rememberGaps(
      storage,
      subject.slug,
      { at, agent: answer.agent, readCount: lines.length, rows: picked },
      { now: new Date() },
    ).catch(() => undefined);
  });

  /**
   * The judgement to show: this visit's, else the remembered one — but only for
   * the sections the rules still find (`ADR-0174`).
   */
  const answered = useMemo(() => {
    if (items !== null) {
      return { items, agent, at: judgedAt };
    }
    if (remembered === undefined || remembered === null) {
      return null;
    }
    const byTitle = new Map(gaps.map((gap) => [gap.title, gap]));
    const restored = remembered.rows.flatMap((row): readonly GapItem[] => {
      const gap = byTitle.get(row.id);
      return gap === undefined ? [] : [{ gap, topic: row.topic, why: row.why }];
    });
    return restored.length === 0
      ? null
      : { items: restored, agent: remembered.agent, at: remembered.at };
  }, [items, agent, judgedAt, remembered, gaps]);

  const shown: readonly GapItem[] = useMemo(
    () =>
      (answered?.items ?? gaps.map((gap): GapItem => ({ gap, topic: null, why: '' }))).slice(
        0,
        limit,
      ),
    [answered, gaps, limit],
  );

  return useMemo(
    () => ({
      isAsking: ai.isRunning,
      isPicked: answered !== null,
      items: shown,
      isEmpty: shown.length === 0,
      agent: answered?.agent ?? null,
      judgedAt: answered?.at ?? null,
      error: ai.error,
      ask,
    }),
    [ai.isRunning, ai.error, answered, shown, ask],
  );
};
