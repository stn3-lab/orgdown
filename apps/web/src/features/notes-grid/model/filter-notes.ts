/**
 * Narrowing the notes list (`F-OE-005`).
 *
 * Browsing is how a workspace is understood and searching is how something is
 * found, and a list of cards is only usable while it fits on a screen. So the
 * page can be narrowed three ways — by words that appear in the note, by the
 * tags the note carries, and by how far along the document is — and all of them
 * run over the notes already in memory, so typing does not cost a read.
 *
 * Nothing here is a query language: the journal's search owns that (`F-OE-014`),
 * with its `tag:` and `todo:` filters. This is the smaller act of filtering what
 * is on screen.
 */

import { extractTags, type Note } from '@orgdown/orgdown-core';
import { foldForMatch } from '@orgdown/orgdown-index';
import {
  NOTE_STATUS_BUCKETS,
  statusBucketOf,
  type NoteStatusBucket,
} from '@/entities/note/model/note-status';

/** What the notes list is narrowed to. */
export interface NoteFilter {
  /** Words to look for in the title or the body. */
  readonly query: string;
  /** Tags that all have to be present, by bare name. */
  readonly tags: readonly string[];
  /**
   * How far along the document has to be, or `null` for any.
   *
   * One bucket rather than a set: "show me the drafts" is a question with one
   * answer, and a second state would mean "both of these", which is not
   * something anyone asks for while writing.
   */
  readonly status: NoteStatusBucket | null;
}

/** A filter that narrows nothing. */
export const EMPTY_NOTE_FILTER: NoteFilter = { query: '', tags: [], status: null };

/**
 * Whether a filter is doing anything.
 * @param filter - Filter to test.
 * @returns `true` when the list is showing everything.
 */
export const isFiltering = (filter: NoteFilter): boolean =>
  filter.query.trim() !== '' || filter.tags.length > 0 || filter.status !== null;

/**
 * Whether a note matches the words typed.
 * @param note - Note to test.
 * @param needle - Lower-cased query.
 * @returns `true` when the title or body contains it.
 */
/**
 * Whether the note holds the words, the way they might have been typed.
 *
 * The same fold the journal's search uses (`ADR-0171`): case, full-width forms
 * and whitespace are all differences between what somebody types and what a
 * document holds, and the list narrowing to nothing because an IME inserted a
 * space is the same lie as a search doing it.
 *
 * @param note - The note.
 * @param needle - The query, already folded.
 * @returns `true` when the title or the body holds it.
 */
const mentions = (note: Note, needle: string): boolean =>
  foldForMatch(note.title).includes(needle) || foldForMatch(note.body).includes(needle);

/**
 * Narrows the list.
 *
 * Tags are combined with AND, because picking a second tag is a person asking
 * for less: `#work` and `#reading` together mean the notes that are both.
 *
 * @param notes - Every note, in the order the list shows them.
 * @param filter - What to narrow to.
 * @returns The notes that match, in the original order.
 */
export const filterNotes = (notes: readonly Note[], filter: NoteFilter): readonly Note[] => {
  if (!isFiltering(filter)) {
    return notes;
  }

  const needle = foldForMatch(filter.query);
  const wanted = filter.tags.map((tag) => tag.toLowerCase());

  return notes.filter((note) => {
    if (needle !== '' && !mentions(note, needle)) {
      return false;
    }
    if (filter.status !== null && statusBucketOf(note) !== filter.status) {
      return false;
    }
    if (wanted.length === 0) {
      return true;
    }
    const carried = new Set(extractTags(note.body).map((tag) => tag.toLowerCase()));
    return wanted.every((tag) => carried.has(tag));
  });
};

/** One tag, and how many notes carry it. */
export interface NoteTagCount {
  readonly tag: string;
  readonly count: number;
}

/**
 * Counts the tags across the notes, most used first.
 *
 * The chips are the vocabulary of what is actually here, so they are built from
 * the notes rather than from a stored list of what tags exist.
 *
 * @param notes - Every note.
 * @returns Tags, most used first, then alphabetically.
 */
export const noteTagCounts = (notes: readonly Note[]): readonly NoteTagCount[] => {
  const counts = new Map<string, number>();

  for (const note of notes) {
    for (const tag of extractTags(note.body)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((left, right) =>
      left.count === right.count ? left.tag.localeCompare(right.tag) : right.count - left.count,
    );
};

/**
 * Whether a tag is in the filter.
 * @param filter - Current filter.
 * @param tag - Tag to look for.
 * @returns `true` when it is selected.
 */
export const hasTag = (filter: NoteFilter, tag: string): boolean =>
  filter.tags.some((chosen) => chosen.toLowerCase() === tag.toLowerCase());

/**
 * Adds or removes a tag.
 * @param filter - Current filter.
 * @param tag - Tag to toggle.
 * @returns The new filter.
 */
export const toggleTag = (filter: NoteFilter, tag: string): NoteFilter => ({
  ...filter,
  tags: hasTag(filter, tag)
    ? filter.tags.filter((chosen) => chosen.toLowerCase() !== tag.toLowerCase())
    : [...filter.tags, tag],
});

/** One state, and how many notes are in it. */
export interface NoteStatusCount {
  readonly bucket: NoteStatusBucket;
  readonly count: number;
}

/**
 * Counts the notes in each state, in the order the states are offered.
 *
 * Buckets nobody is in are left out, for the same reason a tag chip is built
 * from the notes: a chip that always reads zero is furniture.
 *
 * @param notes - Every note.
 * @returns One row per state that has notes in it.
 */
export const noteStatusCounts = (notes: readonly Note[]): readonly NoteStatusCount[] =>
  NOTE_STATUS_BUCKETS.map((bucket) => ({
    bucket,
    count: notes.filter((note) => statusBucketOf(note) === bucket).length,
  })).filter((entry) => entry.count > 0);

/**
 * Narrows the list to one state, or clears the choice when it is picked again.
 * @param filter - Current filter.
 * @param bucket - State to show.
 * @returns The new filter.
 */
export const toggleStatus = (filter: NoteFilter, bucket: NoteStatusBucket): NoteFilter => ({
  ...filter,
  status: filter.status === bucket ? null : bucket,
});
