import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { formatTimeOfDay } from '@/shared/lib/date/format-captured-at';
import { DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES } from '@/shared/lib/settings/journal-moment-window';
import { extractTagTokens } from '@orgdown/orgdown-core';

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

/** The facts a day chapter can state without reading the records again. */
export interface JournalDayFacts {
  /** How many records the day holds. */
  readonly count: number;
  /** Earliest readable clock time, or an empty string. */
  readonly firstTime: string;
  /** Latest readable clock time, or an empty string. */
  readonly lastTime: string;
  /** Checkbox records that are still open. */
  readonly openTasks: number;
  /** Records that remember where they were read. */
  readonly sources: number;
  /** Distinct Org tags written in the day's records. */
  readonly tags: readonly string[];
}

/** One cluster of records written close together. */
export interface JournalMoment {
  /** Records in the order the stream shows them. */
  readonly entries: readonly JournalEntryRef[];
  /** The local day all entries share. */
  readonly day: string;
  /** Clock label for the moment, e.g. `10:30`. */
  readonly label: string;
  /** Whether more than one record belongs to this moment. */
  readonly isBurst: boolean;
}

const dayOf = (ref: JournalEntryRef): string =>
  ref.entry.day === '' ? ref.bucket.id : ref.entry.day;

const timestampOf = (ref: JournalEntryRef): number => {
  const time = new Date(ref.entry.createdAt).getTime();
  return Number.isNaN(time) ? Number.NaN : time;
};

/**
 * Describes a day the way its chapter header reads it.
 *
 * @param group - Day section.
 * @returns Count, span, task/source counts and the tag vocabulary.
 */
export const journalDayFacts = (group: JournalGroup): JournalDayFacts => {
  const times = group.entries
    .map((ref) => formatTimeOfDay(ref.entry.createdAt))
    .filter((time) => time !== '')
    .sort();
  const tags = new Set<string>();
  let openTasks = 0;
  let sources = 0;

  for (const ref of group.entries) {
    if (ref.entry.sourceUrl !== null || ref.entry.capturedFrom !== null) {
      sources += 1;
    }
    for (const line of ref.entry.content.split(/\r?\n/u)) {
      const checkbox = /^\s*[-+*]\s+\[([ xX-])\]/u.exec(line);
      if (checkbox !== null && !/[xX]/u.test(checkbox[1] ?? '')) {
        openTasks += 1;
      }
    }
    for (const token of extractTagTokens(ref.entry.content, {
      firstLineIsHeadlineFragment: true,
    })) {
      tags.add(token.name);
    }
  }

  return {
    count: group.entries.length,
    firstTime: times[0] ?? '',
    lastTime: times[times.length - 1] ?? '',
    openTasks,
    sources,
    tags: [...tags].sort((left, right) => left.localeCompare(right)),
  };
};

/**
 * Builds the temporal rhythm inside one day.
 *
 * Nearby records become one visible moment. The rule is about adjacent
 * records, so a run of notes can stay together even when its first and last
 * clocks are more than one window apart. The source order is preserved because
 * it may carry a manual move.
 *
 * @param entries - Records belonging to one local day, in display order.
 * @param momentWindowMinutes - Longest adjacent gap that still reads as one
 *   moment.
 * @returns The day's moments.
 */
export const journalDayRhythm = (
  entries: readonly JournalEntryRef[],
  momentWindowMinutes = DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES,
): readonly JournalMoment[] => {
  const moments: JournalMoment[] = [];
  let current: JournalEntryRef[] = [];

  const flush = (): void => {
    if (current.length === 0) {
      return;
    }
    const first = current[0];
    if (first === undefined) {
      return;
    }
    moments.push({
      entries: current,
      day: dayOf(first),
      label: formatTimeOfDay(first.entry.createdAt),
      isBurst: current.length > 1,
    });
    current = [];
  };

  for (const ref of entries) {
    const previous = current[current.length - 1];
    if (previous === undefined) {
      current.push(ref);
      continue;
    }

    const previousAt = timestampOf(previous);
    const nextAt = timestampOf(ref);
    const sameDay = dayOf(previous) === dayOf(ref);
    const distance =
      Number.isNaN(previousAt) || Number.isNaN(nextAt)
        ? Number.POSITIVE_INFINITY
        : Math.abs(nextAt - previousAt) / 60_000;
    if (!sameDay || distance > momentWindowMinutes) {
      flush();
      current.push(ref);
      continue;
    }
    current.push(ref);
  }
  flush();
  return moments;
};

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
  const facts = journalDayFacts(group);
  if (facts.firstTime === '') {
    return `${facts.count} 条`;
  }

  return facts.lastTime === facts.firstTime
    ? `${facts.count} 条 · ${facts.firstTime}`
    : `${facts.count} 条 · ${facts.firstTime}–${facts.lastTime}`;
};
