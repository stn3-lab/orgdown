import { describe, expect, it } from 'vitest';
import {
  notePath,
  noteSlug,
  parseNotePath,
  unreadableNoteFiles,
  uniqueNotePath,
} from './paths.ts';

describe('noteSlug', () => {
  it('turns a title into a readable file name', () => {
    expect(noteSlug('Reading Notes')).toBe('reading-notes');
    expect(noteSlug('间隔重复 与 记忆')).toBe('间隔重复-与-记忆');
  });

  it('removes characters a file name cannot carry', () => {
    // A path separator becomes a separator rather than vanishing, so `a/b`
    // reads as `a-b` and not as `ab`.
    expect(noteSlug('a/b\\c:d*e?f')).toBe('a-b-cdef');
    expect(noteSlug('  spaced  out  ')).toBe('spaced-out');
  });

  it('collapses separators and trims the edges', () => {
    expect(noteSlug('--a -  b--')).toBe('a-b');
  });

  it('falls back when nothing usable is left', () => {
    // A title of only punctuation must still produce a file name.
    expect(noteSlug('!!!')).toBe('note');
    expect(noteSlug('')).toBe('note');
  });

  it('bounds the length', () => {
    expect(noteSlug('x'.repeat(200))).toHaveLength(60);
  });
});

describe('notePath and parseNotePath', () => {
  it('round-trips a slug', () => {
    expect(parseNotePath(notePath('reading-notes'))).toBe('reading-notes');
  });

  it('rejects paths that are not notes', () => {
    expect(parseNotePath('journal/2026/2026-09-07.org')).toBeNull();
    expect(parseNotePath('notes/nested/deep.org')).toBeNull();
    expect(parseNotePath('notes/reading.md')).toBeNull();
  });
});

describe('uniqueNotePath', () => {
  it('uses the slug when it is free', () => {
    expect(uniqueNotePath('ideas', [])).toBe('notes/ideas.org');
  });

  it('avoids overwriting an existing note', () => {
    // Two notes about the same topic is normal; overwriting one is not.
    expect(uniqueNotePath('ideas', ['notes/ideas.org'])).toBe('notes/ideas-2.org');
    expect(uniqueNotePath('ideas', ['notes/ideas.org', 'notes/ideas-2.org'])).toBe(
      'notes/ideas-3.org',
    );
  });
});

describe('unreadableNoteFiles', () => {
  it('names the files in the notes directory no surface shows', () => {
    // A note is `notes/<name>.org` and nothing else, so anything beside that
    // shape is invisible — and invisible is what has to be said (`ADR-0188`).
    expect(
      unreadableNoteFiles([
        'notes/间隔重复.org',
        'notes/草稿.md',
        'notes/2026/九月.org',
        'notes/.DS_Store',
        'journal/2026/2026-09-07.org',
      ]),
    ).toEqual(['notes/草稿.md', 'notes/2026/九月.org']);
  });
});
