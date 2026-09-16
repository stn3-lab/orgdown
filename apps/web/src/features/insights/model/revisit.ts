/**
 * What is worth going back to (`F-IA-005` US5).
 *
 * The product asks for a "daily or weekly insight": a small, unhurried list of
 * things the workspace thinks deserve another look. What that must **not** be is
 * a feed that arrives on its own — `ADR-0036` settled that unattended
 * intelligence has to be asked for — so it is a section of the 洞察 page whose
 * first answer costs nothing: three rules over what the workspace already says
 * about itself, each one readable as a sentence.
 *
 * * **很久没动过** — nothing points at it, it points at nothing, it carries no
 *   tags, and it is a month old. Written once, never used since.
 * * **还有人指着它** — something else still references it, and it is a month old.
 *   The graph says it matters; nothing has touched it since.
 * * **还有没做完的事** — it still carries open checkboxes, and it is two weeks
 *   old. A task nobody finished, or deleted, or did.
 *
 * Two things are deliberately absent. There is **no record of what you opened**:
 * the application keeps none, and keeping one would be a second store of state
 * that the files cannot rebuild (`ADR-0002`) — so "forgotten" is said about the
 * document's own date, and the interface says it that way rather than pretending
 * to know what you looked at ("你很久没看了" would be a claim we cannot check).
 * And there is **no clock**: today is passed in, the way the heatmap takes it.
 */

import { daysBetween } from '@/shared/lib/date/day-arithmetic';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';

/** Why one document is on the list. */
export type RevisitReason = 'quiet' | 'still-pointed-at' | 'open-work';

/** How each reason reads in the interface. */
export const REVISIT_REASON_LABELS: Readonly<Record<RevisitReason, string>> = {
  quiet: '很久没动过',
  'still-pointed-at': '还有人指着它',
  'open-work': '还有没做完的事',
};

/** How long a document has to sit unused before it counts as forgotten. */
export const QUIET_DAYS = 30;

/**
 * How long an unfinished task has to sit before it is worth mentioning.
 *
 * Shorter than {@link QUIET_DAYS}: a task written last week may still be on its
 * way, while "nothing points at it and it carries no tags" needs more time to be
 * sure nobody meant to do something with it.
 */
export const OPEN_WORK_DAYS = 14;

/** One document worth going back to, and the rule that put it there. */
export interface RevisitCandidate {
  /** The document, with the facts that decided it. */
  readonly material: DocumentMaterial;
  readonly reason: RevisitReason;
  /** Whole days since the document's own date. */
  readonly ageDays: number;
}

/**
 * How strongly each reason asks for attention, smallest first.
 *
 * Unfinished work first: it is the only one of the three that names something a
 * person can *do* this minute. Then the graph's opinion, then plain silence.
 */
const PRIORITY: Readonly<Record<RevisitReason, number>> = {
  'open-work': 0,
  'still-pointed-at': 1,
  quiet: 2,
};

/**
 * The rule a document falls under, if any.
 *
 * One reason per document, the strongest first: a card that says three things
 * says nothing, and the reasons overlap by construction (an unlinked, untagged,
 * unfinished entry is all three).
 *
 * @param material - The document.
 * @param ageDays - How long since its own date.
 * @returns The reason, or `null` when it is not worth resurfacing.
 */
const reasonFor = (material: DocumentMaterial, ageDays: number): RevisitReason | null => {
  if (material.openTasks > 0 && ageDays >= OPEN_WORK_DAYS) {
    return 'open-work';
  }
  if (material.backlinks > 0 && ageDays >= QUIET_DAYS) {
    return 'still-pointed-at';
  }
  if (
    material.tags.length === 0 &&
    material.references.length === 0 &&
    material.backlinks === 0 &&
    ageDays >= QUIET_DAYS
  ) {
    return 'quiet';
  }
  return null;
};

/**
 * The documents worth going back to, strongest first.
 *
 * A document with no date is left out rather than treated as new or as ancient:
 * a carrier that cannot say when a file was written has said nothing about
 * whether it is forgotten (`ADR-0020`), and a guess here would be a small lie
 * with a card around it.
 *
 * @param material - Every document, as the repository reports it.
 * @param today - Local day, `YYYY-MM-DD`, passed in so this is testable.
 * @returns The candidates, in the order they deserve attention.
 */
export const revisitCandidates = (
  material: readonly DocumentMaterial[],
  today: string,
): readonly RevisitCandidate[] =>
  material
    .flatMap((one): readonly RevisitCandidate[] => {
      if (one.day === '') {
        return [];
      }
      const ageDays = daysBetween(one.day, today);
      const reason = reasonFor(one, ageDays);
      return reason === null ? [] : [{ material: one, reason, ageDays }];
    })
    .sort(
      (left, right) =>
        PRIORITY[left.reason] - PRIORITY[right.reason] ||
        right.ageDays - left.ageDays ||
        left.material.key.localeCompare(right.material.key),
    );

/**
 * What a candidate says about itself, in the program's own words.
 *
 * The interface shows this before any model is asked, and beside whatever the
 * agent adds: a reason the program can check, and then a sentence about why it
 * might be worth reading *today*. The first is ours to state; the second is the
 * judgement we ask for.
 *
 * @param candidate - One candidate.
 * @returns One line, e.g. `21 天前写的，里面还有 3 件事没做完`.
 */
export const describeRevisit = (candidate: RevisitCandidate): string => {
  const age = `${candidate.ageDays} 天`;
  switch (candidate.reason) {
    case 'open-work':
      return `${age}前写的，里面还有 ${candidate.material.openTasks} 件事没做完`;
    case 'still-pointed-at':
      return `${age}没动过，但还有 ${candidate.material.backlinks} 处引用指着它`;
    default:
      return `${age}没动过，也没有任何地方指向它`;
  }
};
