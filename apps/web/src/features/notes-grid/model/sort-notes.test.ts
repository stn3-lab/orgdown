import { describe, expect, it } from 'vitest';
import type { Note } from '@orgdown/orgdown-core';
import { isNotesSort } from '@/shared/lib/settings/preferences';
import { sortNotes } from './sort-notes';

const note = (slug: string, title: string): Note => ({
  slug,
  source: '',
  title,
  subtitle: null,
  body: '',
  bodySourceLines: [],
  status: null,
  audience: null,
  aliases: [],
  review: null,
  output: null,
  outputBy: null,
});

const notes = [note('b', 'Beta'), note('a', 'Alpha'), note('c', 'Gamma')];

describe('sortNotes', () => {
  it('orders by title by default', () => {
    expect(sortNotes(notes, { order: 'title' }).map((entry) => entry.title)).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
    ]);
  });

  it('orders by the time each note was last written', () => {
    const times = new Map([
      ['a', 1_700_000_000_000],
      ['b', 1_700_000_300_000],
      ['c', 1_700_000_100_000],
    ]);

    expect(sortNotes(notes, { order: 'recent', times }).map((entry) => entry.title)).toEqual([
      'Beta',
      'Gamma',
      'Alpha',
    ]);
  });

  it('puts a note whose time is unknown last, not first', () => {
    /*
     * "I do not know when this was written" is not "just now": a carrier that
     * cannot answer must not push its notes to the top of the list.
     */
    const times = new Map([['c', 1_700_000_100_000]]);

    expect(sortNotes(notes, { order: 'recent', times }).map((entry) => entry.title)).toEqual([
      'Gamma',
      'Alpha',
      'Beta',
    ]);
  });

  it('falls back to the title when there is no time at all', () => {
    expect(sortNotes(notes, { order: 'recent' }).map((entry) => entry.title)).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
    ]);
  });

  it('breaks a tie with the title, so the order is stable', () => {
    const times = new Map([
      ['a', 1_700_000_000_000],
      ['b', 1_700_000_000_000],
      ['c', 1_700_000_000_000],
    ]);

    expect(sortNotes(notes, { order: 'recent', times }).map((entry) => entry.title)).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
    ]);
  });

  it('leaves the array it was given alone', () => {
    const given = [...notes];
    sortNotes(given, { order: 'recent' });

    expect(given.map((entry) => entry.title)).toEqual(['Beta', 'Alpha', 'Gamma']);
  });
});

describe('isNotesSort', () => {
  it('accepts the two orders and nothing else', () => {
    expect(isNotesSort('title')).toBe(true);
    expect(isNotesSort('recent')).toBe(true);
    expect(isNotesSort('newest')).toBe(false);
    expect(isNotesSort(7)).toBe(false);
  });
});
