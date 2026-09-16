/**
 * What was written on this date in earlier years (`F-LR-003` US3.4).
 *
 * The date is the only thing the entries have in common, and that is the point:
 * a review of the week looks for what a stretch of work amounted to, while this
 * looks for the same *day* in another year — a comparison nobody would think to
 * make and that the files can answer exactly, because every entry carries its day
 * (`F-CI-001`).
 *
 * Nothing is stored and nothing is inferred: the month and day must match, the
 * year must be earlier, and the result is ordered newest first so the nearest
 * past comes first.
 */

/** One entry, as the journal hands it to a review. */
export interface DatedEntry {
  /** Where it lives, for the sources the answer cites. */
  readonly reference: string;
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** What it says. */
  readonly text: string;
}

/**
 * The entries from this date in earlier years.
 *
 * @param entries - Every entry the workspace has.
 * @param today - The day being looked back from, `YYYY-MM-DD`.
 * @returns The matching entries, newest first.
 */
export const onThisDay = (
  entries: readonly DatedEntry[],
  today: string,
): readonly DatedEntry[] => {
  const monthAndDay = today.slice(5);
  const year = today.slice(0, 4);

  return entries
    .filter((entry) => entry.day.slice(5) === monthAndDay && entry.day.slice(0, 4) < year)
    .sort((left, right) => right.day.localeCompare(left.day));
};
