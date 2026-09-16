/**
 * The old notes a piece of new work should know about (`F-IA-005` US4).
 *
 * The user story is the one every second brain is sold on: somebody starts
 * something new — a project, a complaint, a question they have solved before —
 * and the thing they need is a note they wrote two years ago and have since
 * forgotten. The acceptance criteria say "background retrieval" (AC21) and
 * "prefer what is relevant but long unvisited" (AC23), which this product
 * answers its own way:
 *
 * * **the user asks**, because an application that calls a model nobody asked
 *   for turns 静默智能 into a bill (`ADR-0036`, `ADR-0070` §4);
 * * **long unvisited means long ago written**, because there is no record of
 *   what was opened and inventing one would be a second store (`ADR-0002`);
 * * **the candidates come from the user's own edges**: a shared tag or a shared
 *   reference, which is what `findRelated` scores, and never a substring match —
 *   the note from that project is connected to this one by the tag the user
 *   typed, not by a word that happens to repeat.
 *
 * What is left for the agent is the part a graph cannot say: which of these old
 * notes the new one actually needs, and what connects them (`ADR-0072`).
 */

import { findRelated, type RelatedCandidate } from '@orgdown/orgdown-index';
import { daysBetween } from '@/shared/lib/date/day-arithmetic';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';

/** One old document, and why the graph thinks it belongs here. */
export interface OldKnowledge {
  readonly document: DocumentMaterial;
  /** Why it is on the list, in the program's own words (`共同标签 #work · 久未回顾`). */
  readonly reason: string;
  /** Whole days since the document's own date. */
  readonly ageDays: number;
}

/**
 * How old something has to be to count as "old knowledge".
 *
 * Two months, against the revisit rules' month (`ADR-0070`): what this section
 * is looking for is the note from a previous piece of work, and a note from last
 * month is still part of what the user is doing.
 */
export const OLD_DAYS = 60;

/** How many old documents are worth offering at once. */
export const MAX_OLD_KNOWLEDGE = 12;

/** What the graph needs to know about one document. */
const candidateOf = (document: DocumentMaterial): RelatedCandidate => ({
  entryId: document.key,
  day: document.day,
  tags: document.tags,
  references: document.references,
  headline: document.title,
});

/**
 * Whether two documents already point at each other.
 *
 * The same rule `ADR-0068` uses for a discovery: something the note already
 * links to, or that already links to the note, is not a thing to be *reminded*
 * of — it is in front of the reader already.
 *
 * @param left - One document.
 * @param right - The other.
 * @returns `true` when either points at the other.
 */
const connected = (left: DocumentMaterial, right: DocumentMaterial): boolean =>
  left.references.includes(right.key) || right.references.includes(left.key);

/**
 * The old notes this one should know about.
 *
 * @param target - The document being worked on: a new note, usually.
 * @param documents - Every document, as the repository reports them.
 * @param today - Local day, `YYYY-MM-DD`, passed in so this is testable.
 * @returns The candidates, strongest connection first.
 */
export const oldKnowledgeFor = (
  target: DocumentMaterial,
  documents: readonly DocumentMaterial[],
  today: string,
): readonly OldKnowledge[] => {
  const others = documents.filter((document) => document.key !== target.key && document.day !== '');
  const found = findRelated(candidateOf(target), others.map(candidateOf), {
    today,
    staleAfterDays: OLD_DAYS,
    /*
     * Asked for more than will be shown, because the filters below (old enough,
     * not already connected) throw some of them away — and a list shortened
     * before it is filtered would be short for the wrong reason.
     */
    limit: MAX_OLD_KNOWLEDGE * 3,
  });
  const byKey = new Map(documents.map((document) => [document.key, document]));

  return found
    .flatMap((entry): readonly OldKnowledge[] => {
      const document = byKey.get(entry.entryId);
      if (document === undefined || connected(target, document)) {
        return [];
      }
      const ageDays = daysBetween(document.day, today);
      return ageDays >= OLD_DAYS ? [{ document, reason: entry.reason, ageDays }] : [];
    })
    .slice(0, MAX_OLD_KNOWLEDGE);
};
