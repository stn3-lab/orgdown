import { describe, expect, it } from 'vitest';
import { parseNoteFile, parseNotePath, readJournalEntries } from '@orgdown/orgdown-core';
import { CORPUS_DATASET, DATASETS, datasetFor, DEMO_DATASET, EMPTY_DATASET } from './dataset';

/*
 * The corpus dataset exists to be opened, so what it has to be is a workspace the
 * app can read: every case a real note file, every name unique, and the one entry
 * it carries pointing at documents that are actually in it.
 */
const noteFiles = CORPUS_DATASET.files.filter((file) => file.path.startsWith('notes/'));
const journalFiles = CORPUS_DATASET.files.filter((file) => file.path.startsWith('journal/'));

describe('the corpus dataset', () => {
  it('carries every case, with names a note can have', () => {
    expect(noteFiles.length).toBeGreaterThan(300);

    const unusable = noteFiles.filter((file) => parseNotePath(file.path) === null);
    expect(unusable.map((file) => file.path)).toEqual([]);

    // Two cases with the same file name would silently overwrite each other in
    // the carrier, which is the one way a corpus can shrink without saying so.
    const slugs = noteFiles.map((file) => parseNotePath(file.path));
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('reads every case as a note', () => {
    for (const file of noteFiles) {
      const note = parseNoteFile(file.path, file.text);
      expect(note, file.path).not.toBeNull();
      // A fragment may have no `#+TITLE:` — the file name answers for it — but
      // it can never be nameless.
      expect(note?.title, file.path).not.toBe('');
    }
  });

  it('says what it is, and points only at cases it contains', () => {
    expect(journalFiles).toHaveLength(1);
    const entry = readJournalEntries(journalFiles[0]?.text ?? '')[0];
    expect(entry, 'the dataset carries one entry saying what it is').toBeDefined();

    const known = new Set(noteFiles.map((file) => parseNotePath(file.path)));
    const links = [...(journalFiles[0]?.text ?? '').matchAll(/\[\[orgdown:\/\/note\/([^\]|]+)/g)].map(
      (match) => match[1] as string,
    );

    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((slug) => !known.has(slug))).toEqual([]);
  });
});

describe('choosing a dataset', () => {
  it('reads the name the development server was started with', () => {
    /*
     * The demo's dates are moved to the day it is seeded (`ADR-0267`), so the
     * dataset is the fixtures with today's day at the end, not the object.
     */
    const demo = datasetFor('demo', '2026-10-28');
    expect(demo.name).toBe('demo');
    expect(demo.files.map((file) => file.path)).toContain('journal/2026/2026-10-28.org');
    expect(demo.files.find((file) => file.path === 'journal/2026/2026-10-28.org')?.text).toContain(
      '#+TITLE: 2026-10-28',
    );
    expect(demo).not.toBe(DEMO_DATASET);

    // The corpus is a parser's casebook, not a week: its dates are its own.
    expect(datasetFor('corpus', '2026-10-28')).toBe(CORPUS_DATASET);
    /*
     * `empty` is the third one (`ADR-0181`): the state a new user meets, which
     * before this was reached by deleting the carrier by hand (`F5`).
     */
    expect(datasetFor('empty', '2026-10-28')).toBe(EMPTY_DATASET);
    expect(EMPTY_DATASET.files).toEqual([]);
    expect(Object.keys(DATASETS).sort()).toEqual(['corpus', 'demo', 'empty']);
  });

  it('falls back to the demo when the name is a typo', () => {
    // The variable is typed by hand; an empty workspace would look like a broken
    // application rather than like a typo.
    const fallback = datasetFor('dmeo', '2026-10-28');
    expect(fallback.name).toBe('demo');
    expect(fallback.files.map((file) => file.path)).toContain('journal/2026/2026-10-28.org');
  });
});
