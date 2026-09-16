// The review: what was written that nothing has come of yet.
//
// The one objection the research kept raising is that captures rot (R10, R11):
// a thought that is written down and never used again is not knowledge, it is a
// receipt. The answer this product chose is not "empty your inbox" — the
// timeline is a log (`ADR-0025`) — but **promotion** (`ADR-0032`), which needs
// one thing the interface did not have: a place that says which records nothing
// has come of yet.
//
// "Used" is not a matter of taste, and it is not stored: a record has been used
// if something points at it, or if it carries work. Everything else is a
// candidate for a review, and the review is where an agent may one day propose
// something (`ADR-0032`, decision 6: an agent proposes, the user decides).

import type { JournalEntryRef, WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { entryHeadline } from '@/entities/journal-entry/model/headline';
import { documentId } from '@orgdown/orgdown-core';

/** One record as the review sees it. */
export interface ReviewEntry {
  /** Entry identifier. */
  readonly id: string;
  /** Local day it was captured, `YYYY-MM-DD`. */
  readonly day: string;
  /** When it was captured, `HH:MM`. */
  readonly time: string;
  /** Its first line. */
  readonly headline: string;
  /** The rest of it, for the preview. */
  readonly snippet: string;
  /** How many documents point at it. */
  readonly backlinks: number;
  /** Whether a task is written in it already. */
  readonly hasTask: boolean;
}

/** What the review found. */
export interface Review {
  /**
   * How many records the workspace holds at all.
   *
   * Kept apart from {@link thisWeek} because "nothing needs your attention" and
   * "there is nothing to review yet" are different sentences, and the page that
   * said the first one over an empty workspace was telling a new user that every
   * one of their zero records had a home (`ADR-0181`).
   */
  readonly total: number;
  /** Records from this week, whether or not anything came of them. */
  readonly thisWeek: number;
  /** Records from this week that nothing has come of. */
  readonly thisWeekUnused: number;
  /** Every record nothing has come of, newest first. */
  readonly unused: readonly ReviewEntry[];
}

/** The hour and minute of an entry, in the reader's own time. */
const clockOf = (isoTimestamp: string): string => {
  const at = new Date(isoTimestamp);
  if (Number.isNaN(at.getTime())) {
    return '';
  }
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
};

/** The first line of an entry, which is what it is called. */
/** Everything after the first line, as one line, for the preview. */
const snippetOf = (content: string): string =>
  content.split('\n').slice(1).join(' ').replace(/\s+/g, ' ').trim();

/**
 * Works out what a review should say.
 *
 * @param entries - Every entry in the workspace, newest first.
 * @param tasks - Every task the workspace holds, open and finished.
 * @param backlinks - How many documents point at each document, keyed by
 *   {@link documentId}.
 * @param options - The first day of the week the review is about.
 * @returns The counts and the records nothing has come of.
 */
export const buildReview = (
  entries: readonly JournalEntryRef[],
  tasks: readonly WorkspaceTask[],
  backlinks: ReadonlyMap<string, number>,
  options: { readonly weekStart: string },
): Review => {
  /** Entry ids that carry a task, from either list. */
  const withTasks = new Set(
    tasks.filter((task) => task.kind === 'journal').map((task) => task.id),
  );

  const rows: ReviewEntry[] = entries.map((ref) => {
    const id = documentId('journal', ref.entry.id);
    return {
      id: ref.entry.id,
      day: ref.entry.day === '' ? ref.bucket.id : ref.entry.day,
      time: clockOf(ref.entry.createdAt),
      headline: entryHeadline(ref.entry.content),
      snippet: snippetOf(ref.entry.content),
      backlinks: backlinks.get(id) ?? 0,
      hasTask: withTasks.has(ref.entry.id),
    };
  });

  const unused = rows.filter((row) => row.backlinks === 0 && !row.hasTask);
  const weekly = rows.filter((row) => row.day >= options.weekStart);

  return {
    total: rows.length,
    thisWeek: weekly.length,
    thisWeekUnused: weekly.filter((row) => row.backlinks === 0 && !row.hasTask).length,
    unused,
  };
};

/**
 * Groups records by the day they were captured, newest day first.
 *
 * The review keeps the timeline's own reading order, so a record is recognised
 * by where it sits in the week rather than by an order invented for reviewing.
 *
 * @param entries - The records to group, newest first.
 * @returns One group per day, in the order they were given.
 */
export const groupByDay = (
  entries: readonly ReviewEntry[],
): readonly { readonly day: string; readonly entries: readonly ReviewEntry[] }[] => {
  const groups = new Map<string, ReviewEntry[]>();
  for (const entry of entries) {
    const existing = groups.get(entry.day);
    if (existing === undefined) {
      groups.set(entry.day, [entry]);
    } else {
      existing.push(entry);
    }
  }
  return [...groups.entries()].map(([day, group]) => ({ day, entries: group }));
};

/**
 * Why a record counts as unused, in words a person would use.
 *
 * Said out loud because "unused" is a judgement about somebody's thinking: a
 * list of records with no reason beside them reads as an accusation rather than
 * as an invitation.
 *
 * @returns The sentence the review shows above the list.
 */
export const UNUSED_EXPLANATION =
  '没有文档引用它们，里面也没有待办。它们只是被记下来了——提升一条就是给它一个去处。';
