/**
 * The 洞察 page's "no name for it yet" list (`F-IA-005` US2).
 *
 * The same split as everywhere else in this product (`ADR-0008`, `ADR-0036`,
 * `ADR-0071`): **the program counts** — a word several recent documents keep
 * using, that is not already a tag (`model/emerging.ts`) — and **the agent
 * reads** the evidence and says whether there is a subject behind the word, and
 * what it would be called. Nothing it says is written: a name becomes a tag only
 * when the user presses the button on that card.
 */

import { useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import {
  emergingThemesPrompt,
  MAX_THEME_CANDIDATES,
  type ThemeCandidateLine,
} from '@/ai/prompts/emerging-themes-prompt';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import type { StoragePort } from '@/shared/lib/storage';
import type { EmergingTheme } from '../model/emerging';
import { parseThemeProposals, type ThemeProposal } from '../model/theme-proposals';
import { readStoredThemes, rememberThemes } from '../model/theme-store';

/** One word worth looking at, with whatever anybody has said about it. */
export interface ThemeItem {
  readonly theme: EmergingTheme;
  /** The agent's suggestion, or `null` while the list is still the rules'. */
  readonly proposal: ThemeProposal | null;
}

/** The list, and the way to ask what it might be called. */
export interface EmergingThemes {
  readonly isAsking: boolean;
  /** Whether the list is the agent's answer rather than the rules'. */
  readonly isPicked: boolean;
  readonly items: readonly ThemeItem[];
  /** Whether there is nothing to show, from either half. */
  readonly isEmpty: boolean;
  /** Which agent answered, or `null` before one has. */
  readonly agent: string | null;
  /**
   * When that answer was made, as an ISO moment, or `null`.
   *
   * A naming is dated because it is about a workspace that keeps being written
   * in: "you have been circling this" said a month ago is a different claim from
   * the same sentence said this morning (`ADR-0166`, `ADR-0174`).
   */
  readonly namedAt: string | null;
  /** Why the last ask failed, or `null`. */
  readonly error: string | null;
  readonly ask: () => Promise<void>;
}

/**
 * How many words the rules show on their own.
 *
 * Three, for the same reason the revisit list shows three: a page that opens
 * with a dozen words is a list to work through, and the question "what have I
 * been writing about" has a short answer or none.
 */
export const SHOWN_BEFORE_AGENT = 3;

/**
 * Finds the words the recent writing keeps returning to, and asks what they are.
 *
 * @param themes - The rules' answer, strongest first.
 * @param today - Local day, for the request's own sentence.
 * @param storage - Workspace carrier, where the naming is kept.
 * @returns The list, and the action that asks for a name.
 */
export const useEmergingThemes = (
  themes: readonly EmergingTheme[],
  today: string,
  storage: StoragePort,
): EmergingThemes => {
  const ai = useAiAssist();
  /** How many this workspace wants to look at (`F-IA-005` AC32). */
  const limit = useInsightLimit('themes');
  const [items, setItems] = useState<readonly ThemeItem[] | null>(null);
  const [agent, setAgent] = useState<string | null>(null);
  /** When the answer on screen was made. */
  const [namedAt, setNamedAt] = useState<string | null>(null);

  /*
   * What a previous visit left behind. Read once per carrier, and never asked
   * for: the whole point is that the naming is already there (`ADR-0174`).
   */
  const { data: remembered } = useRequest(
    () => readStoredThemes(storage, { now: new Date() }),
    { refreshDeps: [storage] },
  );

  const ask = useMemoizedFn(async () => {
    const lines: ThemeCandidateLine[] = themes.slice(0, MAX_THEME_CANDIDATES).map((theme) => ({
      id: theme.term,
      count: theme.documents.length,
      latest: theme.latest,
      members: theme.documents.map((document) => ({
        id: document.key,
        title: document.title,
        day: document.day,
        excerpt: document.snippet,
      })),
    }));
    if (lines.length === 0) {
      return;
    }

    const answer = await ai.run(emergingThemesPrompt.build({ today, themes: lines }));
    if (answer === null) {
      return;
    }

    const byTerm = new Map(themes.map((theme) => [theme.term, theme]));
    const at = new Date().toISOString();
    /* Read once: the list on screen and the rows written down are one answer. */
    const proposals = parseThemeProposals(
      answer.text,
      lines.map((line) => line.id),
      limit,
    );
    setAgent(answer.agent);
    setNamedAt(at);
    setItems(
      proposals.flatMap((proposal): readonly ThemeItem[] => {
        const theme = byTerm.get(proposal.id);
        return theme === undefined ? [] : [{ theme, proposal }];
      }),
    );

    /*
     * The answer is kept, so the next visit does not pay for it again. A file
     * that cannot be written is not worth an error message where the list is:
     * the naming is on screen either way, and the worst it costs is one more
     * question next time.
     */
    void rememberThemes(
      storage,
      {
        at,
        agent: answer.agent,
        readCount: lines.length,
        rows: proposals.map((proposal) => ({
          id: proposal.id,
          name: proposal.name,
          why: proposal.why,
        })),
      },
      { now: new Date() },
    ).catch(() => undefined);
  });

  /**
   * The naming to show: this visit's, else the remembered one — but only for
   * the words the rules still count (`ADR-0174`).
   */
  const answered = useMemo(() => {
    if (items !== null) {
      return { items, agent, at: namedAt };
    }
    if (remembered === undefined || remembered === null) {
      return null;
    }
    const byTerm = new Map(themes.map((theme) => [theme.term, theme]));
    const restored = remembered.rows.flatMap((row): readonly ThemeItem[] => {
      const theme = byTerm.get(row.id);
      return theme === undefined
        ? []
        : [{ theme, proposal: { id: row.id, name: row.name, why: row.why } }];
    });
    return restored.length === 0
      ? null
      : { items: restored, agent: remembered.agent, at: remembered.at };
  }, [items, agent, namedAt, remembered, themes]);

  const shown = useMemo(
    () =>
      (
        answered?.items ??
        themes
          .slice(0, SHOWN_BEFORE_AGENT)
          .map((theme): ThemeItem => ({ theme, proposal: null }))
      ).slice(0, limit),
    [answered, themes, limit],
  );

  return useMemo(
    () => ({
      isAsking: ai.isRunning,
      isPicked: answered !== null,
      items: shown,
      isEmpty: shown.length === 0,
      agent: answered?.agent ?? null,
      namedAt: answered?.at ?? null,
      error: ai.error,
      ask,
    }),
    [ai.isRunning, ai.error, answered, shown, ask],
  );
};
