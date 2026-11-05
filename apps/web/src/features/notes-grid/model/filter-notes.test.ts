import { describe, expect, it } from 'vitest';
import type { Note } from '@orgdown/orgdown-core';
import {
  EMPTY_NOTE_FILTER,
  filterNotes,
  hasTag,
  isFiltering,
  noteTagCounts,
  toggleTag,
  noteStatusCounts,
  toggleStatus,
} from './filter-notes';

const note = (
  slug: string,
  title: string,
  body: string,
  status: Note['status'] = null,
): Note => ({
  slug,
  source: '',
  title,
  subtitle: null,
  body,
  bodySourceLines: [],
  status,
  audience: null,
  aliases: [],
  review: null,
  output: null,
  outputBy: null,
});

const NOTES: readonly Note[] = [
  note('reading', 'Reading notes', 'about interval repetition #reading'),
  note('plan', 'Plan', 'this week: ship the thing #work'),
  note('retro', 'Retro', 'what went well #work #reading'),
];

describe('filterNotes', () => {
  it('shows everything when nothing is being asked', () => {
    expect(filterNotes(NOTES, EMPTY_NOTE_FILTER)).toEqual(NOTES);
  });

  it('matches the title or the body, ignoring case', () => {
    expect(filterNotes(NOTES, { ...EMPTY_NOTE_FILTER, query: 'RETRO' })).toEqual([NOTES[2]]);
    expect(filterNotes(NOTES, { ...EMPTY_NOTE_FILTER, query: 'ship' })).toEqual([NOTES[1]]);
  });

  it('keeps the order the list was in', () => {
    // Filtering narrows the list; it does not reorder it.
    const notes = [
      note('a', 'Alpha', 'about kestrels'),
      note('b', 'Beta', 'nothing here'),
      note('c', 'Gamma', 'kestrels again'),
    ];

    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTER, query: 'kestrel' }).map((n) => n.slug)).toEqual(
      ['a', 'c'],
    );
  });

  it('asks for every chosen tag at once', () => {
    // Picking a second tag is a person asking for less, not for more.
    expect(filterNotes(NOTES, { ...EMPTY_NOTE_FILTER, tags: ['work'] })).toEqual([NOTES[1], NOTES[2]]);
    expect(filterNotes(NOTES, { ...EMPTY_NOTE_FILTER, tags: ['work', 'reading'] })).toEqual([
      NOTES[2],
    ]);
  });

  it('combines words with tags', () => {
    expect(
      filterNotes(NOTES, { query: 'went well', tags: ['reading'], status: null }).map((n) => n.slug),
    ).toEqual(['retro']);
    expect(filterNotes(NOTES, { query: 'ship', tags: ['reading'], status: null })).toEqual([]);
  });

  it('finds nothing rather than everything when a query matches nothing', () => {
    expect(filterNotes(NOTES, { ...EMPTY_NOTE_FILTER, query: 'zzz' })).toEqual([]);
  });

  it('matches the way the words might have been typed', () => {
    /*
     * `ADR-0171`: the list narrows through the same fold as the journal's
     * search — case, full-width forms and whitespace are differences between
     * what somebody types and what a document holds, and a list that empties
     * because an IME added a space is the same lie as a search that does.
     */
    const notes = [note('a', '间隔重复', '三个尺度：一天、一周、一个月')];

    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTER, query: '间隔 重复' })).toHaveLength(1);
    expect(filterNotes(notes, { ...EMPTY_NOTE_FILTER, query: '尺度: 一天' })).toHaveLength(1);
  });
});

describe('isFiltering', () => {
  it('ignores whitespace', () => {
    expect(isFiltering(EMPTY_NOTE_FILTER)).toBe(false);
    expect(isFiltering({ query: '   ', tags: [], status: null })).toBe(false);
    expect(isFiltering({ query: 'x', tags: [], status: null })).toBe(true);
    expect(isFiltering({ query: '', tags: ['work'], status: null })).toBe(true);
  });
});

describe('noteTagCounts', () => {
  it('counts the tags the notes actually carry, most used first', () => {
    expect(noteTagCounts(NOTES)).toEqual([
      { tag: 'reading', count: 2 },
      { tag: 'work', count: 2 },
    ]);
  });

  it('has nothing to say about notes without tags', () => {
    expect(noteTagCounts([note('a', 'A', 'plain text')])).toEqual([]);
  });
});

describe('toggleTag', () => {
  it('adds a tag, then takes it away again', () => {
    const chosen = toggleTag(EMPTY_NOTE_FILTER, 'work');
    expect(chosen.tags).toEqual(['work']);
    expect(hasTag(chosen, 'WORK')).toBe(true);

    expect(toggleTag(chosen, 'work').tags).toEqual([]);
  });

  it('leaves the query alone', () => {
    expect(toggleTag({ query: 'ship', tags: [], status: null }, 'work')).toEqual({
      query: 'ship',
      tags: ['work'],
      status: null,
    });
  });
});

describe('narrowing by how far along a document is', () => {
  const notes = [
    note('a', 'Alpha', 'alpha', 'draft'),
    note('b', 'Bravo', 'bravo', 'shaping'),
    note('c', 'Charlie', 'charlie', 'published'),
    note('d', 'Delta', 'delta'),
  ];

  it('shows one state at a time', () => {
    expect(
      filterNotes(notes, { ...EMPTY_NOTE_FILTER, status: 'draft' }).map((entry) => entry.slug),
    ).toEqual(['a']);
    expect(
      filterNotes(notes, { ...EMPTY_NOTE_FILTER, status: 'published' }).map((entry) => entry.slug),
    ).toEqual(['c']);
  });

  it('keeps a document that declares nothing in its own bucket', () => {
    // Not a draft: the file makes no claim, and the list says exactly that
    // (`ADR-0027`).
    expect(
      filterNotes(notes, { ...EMPTY_NOTE_FILTER, status: 'unstated' }).map((entry) => entry.slug),
    ).toEqual(['d']);
  });

  it('counts each bucket, and leaves out the ones nobody is in', () => {
    expect(noteStatusCounts(notes)).toEqual([
      { bucket: 'draft', count: 1 },
      { bucket: 'shaping', count: 1 },
      { bucket: 'published', count: 1 },
      { bucket: 'unstated', count: 1 },
    ]);
    expect(noteStatusCounts([])).toEqual([]);
  });

  it('clears the choice when the chosen state is picked again', () => {
    const chosen = toggleStatus(EMPTY_NOTE_FILTER, 'draft');

    expect(chosen.status).toBe('draft');
    expect(isFiltering(chosen)).toBe(true);
    expect(toggleStatus(chosen, 'draft').status).toBeNull();
    expect(toggleStatus(chosen, 'published').status).toBe('published');
  });

  it('combines the state with words and tags', () => {
    expect(
      filterNotes(notes, { query: 'bravo', tags: [], status: 'shaping' }).map(
        (entry) => entry.slug,
      ),
    ).toEqual(['b']);
    expect(filterNotes(notes, { query: 'bravo', tags: [], status: 'draft' })).toEqual([]);
  });
});
