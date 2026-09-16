/**
 * A saved view's own order (`F-OE-014`, `ADR-0117`).
 *
 * A view is a question somebody asks often, and how its answers are *read* is
 * part of the question: 「待整理」 wants the oldest first, a topic view wants its
 * results in an order that does not move when a file is touched again. The
 * search box keeps the order the files themselves are in, because an ad-hoc
 * question has no owner to have decided otherwise.
 *
 * Two functions rather than one because the two kinds of result are genuinely
 * different: an entry has a day and a time, a note has neither (`ADR-0049`), so
 * "oldest first" can only mean something for entries, while "by title" means the
 * same thing for both.
 */

import type { DocumentMatch } from '@orgdown/orgdown-index';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { entryHeadline } from '@/entities/journal-entry/model/headline';
import { formatTimeOfDay } from '@/shared/lib/date/format-captured-at';
import type { SavedQuerySort } from '@/shared/lib/settings/workspace-settings';

/**
 * The day an entry is read under.
 *
 * The bucket's id is the fallback for an entry that never declared a day, which
 * is the same rule the stream's own grouping uses — a second fallback here would
 * sort a view by one date and print it under another.
 *
 * @param ref - The entry.
 * @returns `YYYY-MM-DD`, or the bucket's own id when the entry has no day.
 */
const dayOf = (ref: JournalEntryRef): string =>
  ref.entry.day === '' ? ref.bucket.id : ref.entry.day;

/**
 * Orders matching entries the way a view asked for.
 *
 * @param refs - Entries in the order the search produced them.
 * @param sort - The view's order; `undefined` is the order the files came in.
 * @returns A new array; the input is not sorted in place.
 */
export const sortEntryResults = (
  refs: readonly JournalEntryRef[],
  sort: SavedQuerySort | undefined,
): readonly JournalEntryRef[] => {
  if (sort === undefined || sort === 'document') {
    return refs;
  }
  const ordered = [...refs];
  if (sort === 'title') {
    return ordered.sort((left, right) =>
      entryHeadline(left.entry.content).localeCompare(entryHeadline(right.entry.content)),
    );
  }
  return ordered.sort((left, right) => {
    const leftAt = `${dayOf(left)} ${formatTimeOfDay(left.entry.createdAt)}`;
    const rightAt = `${dayOf(right)} ${formatTimeOfDay(right.entry.createdAt)}`;
    // Oldest first, and equal stamps keep the order the search gave them: a
    // stable list is what makes a view somebody's habit rather than a lottery.
    return leftAt.localeCompare(rightAt);
  });
};

/**
 * Orders matching notes the way a view asked for.
 *
 * A note has no day and no stamp here — reading one costs a file read per note
 * (`ADR-0020`), and a view of a hundred notes should not pay it to reorder
 * itself — so only the title order means anything.
 *
 * @param matches - Notes in the order the search produced them.
 * @param sort - The view's order; `undefined` is the order the search produced.
 * @returns A new array; the input is not sorted in place.
 */
export const sortNoteResults = (
  matches: readonly DocumentMatch[],
  sort: SavedQuerySort | undefined,
): readonly DocumentMatch[] =>
  sort === 'title'
    ? [...matches].sort((left, right) => left.title.localeCompare(right.title))
    : matches;
