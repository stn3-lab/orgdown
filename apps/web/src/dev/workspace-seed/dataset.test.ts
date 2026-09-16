import { describe, expect, it } from 'vitest';
import {
  extractTags,
  extractReferences,
  parseNoteFile,
  parseReference,
  readJournalEntries,
} from '@orgdown/orgdown-core';
import { DEMO_DATASET } from './dataset';

/*
 * The dataset is only worth shipping if it is a workspace the app can actually
 * read: a fixture that parses to nothing would look like a broken feature
 * rather than a broken fixture.
 */
const journalFiles = DEMO_DATASET.files.filter((file) => file.path.startsWith('journal/'));
const noteFiles = DEMO_DATASET.files.filter((file) => file.path.startsWith('notes/'));

describe('the demo dataset', () => {
  it('is a workspace, not an empty folder', () => {
    // A silently empty dataset is the failure mode this test exists for.
    expect(journalFiles.length).toBeGreaterThan(1);
    expect(noteFiles.length).toBeGreaterThan(1);
  });

  it('reads as journal entries', () => {
    for (const file of journalFiles) {
      const entries = readJournalEntries(file.text);
      expect(entries.length, file.path).toBeGreaterThan(0);
      for (const entry of entries) {
        expect(entry.id, file.path).not.toBe('');
        expect(entry.day, file.path).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(entry.content.trim(), file.path).not.toBe('');
      }
    }
  });

  it('reads as notes', () => {
    for (const file of noteFiles) {
      const note = parseNoteFile(file.path, file.text);
      expect(note, file.path).not.toBeNull();
      expect(note?.title, file.path).not.toBe('');
      expect(note?.body.trim(), file.path).not.toBe('');
    }
  });

  it('points only at documents it contains', () => {
    /*
     * The demo's links are its most visible claim — "this entry is about that
     * note" — and a typo in one would show up as a dangling reference on the
     * page. Checking it here keeps the dataset honest.
     */
    const known = new Set([
      ...noteFiles.map((file) => `note:${file.path.slice('notes/'.length, -'.org'.length)}`),
      ...journalFiles.flatMap((file) => readJournalEntries(file.text).map((entry) => `journal:${entry.id}`)),
    ]);

    const links = DEMO_DATASET.files
      .flatMap((file) => extractReferences(file.text))
      .map((reference) => parseReference(reference))
      .filter((parsed) => parsed !== null);

    // The links are recognised at all — including the ones written in Chinese,
    // which is the case a reference pattern can silently drop.
    expect(links.length).toBeGreaterThan(0);

    expect(links.filter((parsed) => !known.has(`${parsed.kind}:${parsed.id}`))).toEqual([]);
  });

  it('shows the tags the app is built around', () => {
    const tags = DEMO_DATASET.files.flatMap((file) => extractTags(file.text));

    // A dataset is also a demonstration: a tag in Chinese, and one with a
    // namespace, are the two things a reader of the app files should see.
    expect(tags).toContain('方法');
    expect(tags).toContain('读书/技术');
  });
});
