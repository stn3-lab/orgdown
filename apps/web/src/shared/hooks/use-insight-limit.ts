/**
 * How many suggestions of one kind this workspace wants (`F-IA-005` AC32).
 *
 * One question, asked where the surface is: a section that is set to zero draws
 * nothing and never asks, and a section with a smaller number draws fewer cards.
 * The rules still count what they count — the number is a **cap on what is
 * offered**, not a quota anybody has to fill.
 */

import { useWorkspace } from '@/app/providers/workspace-context';
import { insightLimit, type InsightKind } from '@/shared/lib/settings/insight-budget';

/**
 * The number this workspace wants for one kind of suggestion.
 *
 * @param kind - Which kind.
 * @returns The cap, or what that kind did before the setting existed.
 */
export const useInsightLimit = (kind: InsightKind): number =>
  insightLimit(useWorkspace().settings.insights, kind);
