import { describe, expect, it } from 'vitest';
import type { DocumentMatch } from '@orgdown/orgdown-index';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { sortEntryResults, sortNoteResults } from './view-order';

/**
 * One entry, dated the way the stream reads it and stamped the way the file
 * writes it.
 *
 * The two are separate on purpose: `day` is the local day an entry is *read*
 * under (and may be empty), while `createdAt` is the instant it was captured.
 */
const entry = (day: string, createdAt: string, content: string): JournalEntryRef =>
  ({
    bucket: { id: day, path: `journal/${day}.org` },
    entry: { id: `${day}${createdAt}`, day, createdAt, content },
  }) as unknown as JournalEntryRef;

const ENTRIES: readonly JournalEntryRef[] = [
  entry('2026-09-14', '2026-09-14T01:15:00.000Z', '丙'),
  entry('2026-09-07', '2026-09-07T00:00:00.000Z', '甲'),
  entry('2026-09-14', '2026-09-14T02:30:00.000Z', '乙'),
];

describe('a view’s own order', () => {
  it('leaves the order the files came in alone', () => {
    /*
     * The default is what an ad-hoc search shows (`ADR-0117`): newest bucket
     * first, which is an order this page did not invent.
     */
    expect(sortEntryResults(ENTRIES, undefined)).toBe(ENTRIES);
    expect(sortEntryResults(ENTRIES, 'document')).toBe(ENTRIES);
  });

  it('reads a view built for review oldest first', () => {
    const ordered = sortEntryResults(ENTRIES, 'oldest');

    expect(ordered.map((ref) => ref.entry.content)).toEqual(['甲', '丙', '乙']);
    // A new array: the list the search handed over is somebody else's.
    expect(ordered).not.toBe(ENTRIES);
    expect(ENTRIES.map((ref) => ref.entry.content)).toEqual(['丙', '甲', '乙']);
  });

  it('reads a view built to be browsed by title', () => {
    expect(sortEntryResults(ENTRIES, 'title').map((ref) => ref.entry.content)).toEqual([
      '丙',
      '乙',
      '甲',
    ]);
  });

  it('orders entries with no day of their own by their bucket', () => {
    const undated = [
      entry('', '2026-09-01T01:00:00.000Z', '有桶没日子'),
      entry('2026-09-01', '2026-09-01T01:00:00.000Z', '有日子'),
    ] as readonly JournalEntryRef[];

    // The same fallback the stream's grouping uses, so a view cannot sort by one
    // date and print the entry under another.
    expect(sortEntryResults(undated, 'oldest')).toEqual(undated);
  });

  it('only reorders notes by title, because a note has no day', () => {
    const notes: readonly DocumentMatch[] = [
      { id: 'b', title: '乙', snippet: '' },
      { id: 'a', title: '甲', snippet: '' },
    ];

    /*
     * `localeCompare` is the same comparison the notes list sorts by, which is
     * the point: a view and the list must not disagree about what "by title"
     * means. (On a machine with no Chinese collation that is code-point order —
     * see `ADR-0117`'s open question about collation.)
     */
    expect(sortNoteResults(notes, 'title').map((note) => note.title)).toEqual(['乙', '甲']);
    // "Oldest" means nothing here: reading a stamp per note is a file read each
    // (`ADR-0020`), and a view should not pay a hundred of them to reorder itself.
    expect(sortNoteResults(notes, 'oldest')).toBe(notes);
    expect(sortNoteResults(notes, undefined)).toBe(notes);
  });
});
