import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { formatTimeOfDay } from '@/shared/lib/date/format-captured-at';

/** How much of the calendar one section of the stream holds. */
export type GroupPeriod = 'day' | 'month';

/** The entries that belong to one section, in the order they are shown. */
export interface JournalGroup {
  /**
   * Local key of the section: `YYYY-MM-DD` for a day, `YYYY-MM` for a month.
   *
   * The key is also what folding remembers, so switching the period simply
   * folds something larger.
   */
  readonly key: string;
  readonly entries: readonly JournalEntryRef[];
}

/**
 * Groups entries into the sections the stream is read in.
 *
 * Order is preserved rather than recomputed: the stream is already ordered
 * newest-first by bucket and by file, and re-sorting here would undo a manual
 * reorder the user just made.
 *
 * @param refs - Entries in display order.
 * @param period - Whether a section is a day or a month.
 * @returns Groups in the same order.
 */
export const groupEntries = (
  refs: readonly JournalEntryRef[],
  period: GroupPeriod = 'day',
): readonly JournalGroup[] => {
  const byGroup = new Map<string, JournalEntryRef[]>();

  for (const ref of refs) {
    const day = ref.entry.day === '' ? ref.bucket.id : ref.entry.day;
    const key = period === 'month' ? day.slice(0, 7) : day;
    const existing = byGroup.get(key);
    if (existing === undefined) {
      byGroup.set(key, [ref]);
    } else {
      existing.push(ref);
    }
  }

  return [...byGroup.entries()].map(([key, entries]) => ({ key, entries }));
};

/**
 * Describes a day in one line, so a folded section still says something.
 *
 * A collapsed outline that shows only a date makes the user open every section
 * to find anything; a count and a time range is the least it can offer.
 *
 * @param group - Group to summarise.
 * @returns Label such as `3 条 · 09:15–21:40`.
 */
export const summariseDay = (group: JournalGroup): string => {
  const count = group.entries.length;
  /*
   * The span is read from the clock rather than from the position in the
   * stream: a day can be shown newest-first or oldest-first (`ADR-0269`), and
   * the summary has to say the same day either way. `HH:mm` sorts by time.
   */
  const times = group.entries
    .map((ref) => formatTimeOfDay(ref.entry.createdAt))
    .filter((time) => time !== '')
    .sort();

  if (times.length === 0) {
    return `${count} 条`;
  }

  const earliest = times[0];
  const newest = times[times.length - 1];
  return newest === earliest ? `${count} 条 · ${newest}` : `${count} 条 · ${earliest}–${newest}`;
};
