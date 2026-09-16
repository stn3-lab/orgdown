import type { Note } from '@orgdown/orgdown-core';

/**
 * The notes whose day has come (`F-LR-003` US3.1, `ADR-0213`).
 *
 * A note can ask to be looked at again with one line, `#+REVIEW: 2026-10-01`
 * (`ADR-0213`), and this is the list that answers it. Three rules, each of them
 * the smallest honest one:
 *
 * * **The day is the author's.** Nothing counts how often a note was opened, and
 *   nothing schedules the next one: this application does not know what was read
 *   (`ADR-0002`), so a review date that "adapts" would be inventing facts.
 * * **A day that has passed is due.** Late is not expired — a note somebody asked
 *   to see in March is still the note they meant in April — so the list keeps it
 *   and says how late it is.
 * * **A note is in this list until its line changes.** There is no "done": the
 *   author moves the day or removes the line, and until then the note is one they
 *   asked to see.
 *
 * @param notes - Every note in the workspace.
 * @param today - Local day, `YYYY-MM-DD`.
 * @returns The due notes, oldest request first, then by title.
 */
export const notesDueForReview = (notes: readonly Note[], today: string): readonly Note[] =>
  notes
    .filter((note) => note.review !== null && note.review <= today)
    .sort((left, right) =>
      left.review === right.review
        ? left.title.localeCompare(right.title)
        : (left.review ?? '').localeCompare(right.review ?? ''),
    );

/**
 * How late one request is, in the words the list uses.
 *
 * @param day - The day the note asked for.
 * @param today - Local day, `YYYY-MM-DD`.
 * @returns A Chinese phrase: `今天` or `N 天前`.
 */
export const reviewLateness = (day: string, today: string): string => {
  const start = Date.parse(`${day}T00:00:00Z`);
  const end = Date.parse(`${today}T00:00:00Z`);
  const days = Math.round((end - start) / 86_400_000);
  if (days <= 0) {
    return '今天';
  }
  return days === 1 ? '昨天' : `${days} 天前`;
};
