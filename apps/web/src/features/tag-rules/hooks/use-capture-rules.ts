/**
 * Running the user's rules on what was just captured (`F-IA-002`).
 *
 * This is the "silent" half of auto-tagging, and silent here means one thing
 * precisely: **the user is not asked again for every entry**. They are not
 * absent from the loop — they wrote the condition, they chose the tags, and the
 * application says what it did. A model is not consulted, so there is nothing to
 * confirm and nothing to be uncertain about: either the entry answers the query
 * or it does not.
 *
 * Two boundaries keep it honest. It runs on a **capture**, never on a timer and
 * never over what is already written, so the number of writes one rule can cause
 * is one per entry that just arrived. And it writes through the ordinary tag
 * path, so a rule's work is one `Cmd+Z` like anything else (`ADR-0036`'s rule
 * about who writes, kept).
 */

import { useMemo } from 'react';
import { useMemoizedFn } from 'ahooks';
import { extractTagTokens, type ReferenceKind } from '@orgdown/orgdown-core';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useJournalRepository } from '@/app/providers/use-workspace-repositories';
import { runningTagRules, tagsFromRules, type AppliedRules } from '../model/tag-rules';
import type { TagRule } from '@/shared/lib/settings/workspace-settings';

/** What a caller gets from this hook. */
export interface CaptureRules {
  /** The workspace's rules, whether or not they are running. */
  readonly rules: readonly TagRule[];
  /**
   * Runs the rules over one document, and writes the tags they ask for.
   *
   * @param target - The document, by family and id.
   * @param content - Its text, for the tags it already carries.
   * @returns What was applied, or `null` when nothing was.
   */
  readonly applyTo: (
    target: { readonly kind: ReferenceKind; readonly id: string },
    content: string,
  ) => Promise<AppliedRules | null>;
}

/**
 * The workspace's tagging rules, and one call that carries them out.
 *
 * @returns The rules, and the function that applies them to a document.
 */
export const useCaptureRules = (): CaptureRules => {
  const { settings } = useWorkspace();
  const repository = useJournalRepository();
  const rules = useMemo(() => settings.tagRules ?? [], [settings.tagRules]);

  const applyTo = useMemoizedFn(
    async (
      target: { readonly kind: ReferenceKind; readonly id: string },
      content: string,
    ): Promise<AppliedRules | null> => {
      const running = runningTagRules(rules);
      if (running.length === 0) {
        return null;
      }

      /*
       * One question per rule, asked of the repository because the engine lives
       * there and the answer has to mean what the search box means. A rule whose
       * query the user has not finished writing answers no, which is why an
       * unreadable query degrades to a search for the words rather than an
       * error — `F-OE-014`'s promise, kept for rules too.
       */
      const matched: TagRule[] = [];
      for (const rule of running) {
        if (await repository.matchesQuery(target, rule.query)) {
          matched.push(rule);
        }
      }
      if (matched.length === 0) {
        return null;
      }

      const present = extractTagTokens(content, {
        firstLineIsHeadlineFragment: true,
      }).map((token) => token.name);
      const tags = tagsFromRules(matched, present);
      if (tags.length === 0) {
        return null;
      }

      await repository.addTagsTo([target], tags);
      return { rules: matched.map((rule) => rule.name), tags };
    },
  );

  return { rules, applyTo };
};
