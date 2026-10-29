import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';

/**
 * The kinds of row a journal record can be, as far as the file itself says.
 *
 * OrgDown writes no `kind` property, so the journal does not ask the reader to
 * file every record before writing it: a record is a to-do when it is a
 * checkbox line, a source when it remembers where it was read, and an ordinary
 * capture otherwise (`ADR-0283`). The filter row is a reading of those two
 * marks, not a second classification of the note.
 */
export type RecordFilter = 'all' | 'next' | 'source';

/** One tag of the filter row. */
export interface RecordFilterOption {
  readonly id: RecordFilter;
  /** The word the stream itself uses for the rows it keeps. */
  readonly label: string;
}

/** The filter row, in reading order. */
export const RECORD_FILTERS: readonly RecordFilterOption[] = [
  { id: 'all', label: '全部' },
  { id: 'next', label: '下一步' },
  { id: 'source', label: '读到这里' },
];

/**
 * Whether a record is a to-do line.
 *
 * The same test draws the checkbox and the 下一步 label on the row, so a filter
 * and its rows cannot disagree about what a to-do is.
 *
 * @param content - The record's text, as written.
 * @returns Whether the first line is a checkbox.
 */
export const isNextStepContent = (content: string): boolean =>
  /^(?:\s*[-+*]\s+\[[ xX-]\])/u.test(content);

/**
 * Whether a record remembers where it was read.
 * @param ref - Entry and the bucket it lives in.
 * @returns Whether it carries a source URL or the document it came from.
 */
export const isSourceRef = (ref: JournalEntryRef): boolean =>
  ref.entry.sourceUrl !== null || ref.entry.capturedFrom !== null;

/**
 * Whether a record belongs to a filter.
 * @param ref - Entry and the bucket it lives in.
 * @param filter - The tag the reader chose.
 * @returns Whether the stream should keep the record.
 */
export const matchesRecordFilter = (ref: JournalEntryRef, filter: RecordFilter): boolean => {
  if (filter === 'next') {
    return isNextStepContent(ref.entry.content);
  }
  if (filter === 'source') {
    return isSourceRef(ref);
  }
  return true;
};

/**
 * How many records of each kind a set holds.
 * @param refs - Records in the order they are read.
 * @returns A count per tag, `all` included.
 */
export const countRecordFilters = (
  refs: readonly JournalEntryRef[],
): Readonly<Record<RecordFilter, number>> => {
  const counts: Record<RecordFilter, number> = { all: refs.length, next: 0, source: 0 };
  for (const ref of refs) {
    if (isNextStepContent(ref.entry.content)) {
      counts.next += 1;
    }
    if (isSourceRef(ref)) {
      counts.source += 1;
    }
  }
  return counts;
};
