import { describe, expect, it } from 'vitest';
import { noteCatalog } from './adoption.ts';

describe('noteCatalog', () => {
  it('keeps notes of its own and adopts Org files kept elsewhere', () => {
    const catalog = noteCatalog([
      'notes/reading.org',
      'notes/ideas.org',
      'notes/dropped.md',
      'articles/history.org',
      'journal/2026/2026-10-31.org',
    ]);

    expect(catalog.root).toBe('notes');
    expect(catalog.bySlug.get('reading')).toBe('notes/reading.org');
    expect(catalog.bySlug.get('history')).toBe('articles/history.org');
    expect(catalog.paths).toEqual([
      'notes/reading.org',
      'notes/ideas.org',
      'articles/history.org',
    ]);
    // Everything in the directory is listed, so the `.md` is reported rather
    // than hidden (`ADR-0188`), and the adopted file gets a logical notes path.
    expect(catalog.listing).toContain('notes/dropped.md');
    expect(catalog.listing).toContain('notes/history.org');
  });

  it('adopts a folder whose Org files stand where they were written', () => {
    const catalog = noteCatalog([
      'linux.org',
      'books/thinking.org',
      'journal/2026/2026-10-31.org',
      '.git/config.org',
      'photo.png',
    ]);

    expect(catalog.root).toBe('workspace');
    expect(catalog.bySlug.get('linux')).toBe('linux.org');
    expect(catalog.bySlug.get('thinking')).toBe('books/thinking.org');
    expect([...catalog.bySlug.values()]).toEqual(['linux.org', 'books/thinking.org']);
    // The journal's files already have a reader; the dot-folder and the image
    // are not the user's notes.
    expect(catalog.listing).not.toContain('journal/2026/2026-10-31.org');
    expect(catalog.listing).not.toContain('photo.png');
  });

  it('addresses every adopted note as the notes path the rest of the product builds', () => {
    const catalog = noteCatalog(['books/thinking.org']);

    expect(catalog.listing).toEqual(['notes/thinking.org']);
  });

  it('keeps the notes directory as the write layout when both layouts exist', () => {
    const catalog = noteCatalog(['notes/reading.org', 'archive/reading.org']);

    expect(catalog.root).toBe('notes');
    expect(catalog.bySlug.get('reading')).toBe('notes/reading.org');
    // The native note keeps its plain name; the older file stays readable
    // under the next deterministic address rather than disappearing.
    expect(catalog.bySlug.get('archive-reading')).toBe('archive/reading.org');
    expect(catalog.listing).toEqual(['notes/reading.org', 'notes/archive-reading.org']);
  });

  it('suffixes an adopted root file when a native note owns its name', () => {
    const catalog = noteCatalog(['notes/linux.org', 'linux.org']);

    expect(catalog.root).toBe('notes');
    expect(catalog.bySlug.get('linux')).toBe('notes/linux.org');
    expect(catalog.bySlug.get('linux-2')).toBe('linux.org');
  });

  it('names a second file of the same name by the folders it sits in', () => {
    const catalog = noteCatalog(['linux.org', 'books/linux.org']);

    expect(catalog.bySlug.get('linux')).toBe('linux.org');
    expect(catalog.bySlug.get('books-linux')).toBe('books/linux.org');
    // Both are readable: adopting a folder must not lose one of its files.
    expect(catalog.paths).toHaveLength(2);
  });

  it('prefers the file nearest the top, whatever order the carrier listed them in', () => {
    const catalog = noteCatalog(['books/linux.org', 'linux.org']);

    expect(catalog.bySlug.get('linux')).toBe('linux.org');
    expect(catalog.bySlug.get('books-linux')).toBe('books/linux.org');
  });

  it('counts up when even the folder-qualified name is taken', () => {
    const catalog = noteCatalog(['linux.org', 'books/linux.org', 'books-linux.org']);

    expect(catalog.bySlug.get('linux')).toBe('linux.org');
    // Same depth, so the plain path order decides: `books-linux.org` comes
    // before `books/linux.org` and takes the qualified name first.
    expect(catalog.bySlug.get('books-linux')).toBe('books-linux.org');
    expect(catalog.bySlug.get('books-linux-2')).toBe('books/linux.org');
  });

  it('stays on the notes directory while there is nothing to adopt', () => {
    // A new workspace: the first note must land in `notes/` as it always has.
    expect(noteCatalog([]).root).toBe('notes');
    expect(noteCatalog(['.orgdown/config.json', 'cover.png']).root).toBe('notes');
  });

  it('adopts even when an empty notes directory is left behind', () => {
    const catalog = noteCatalog(['notes/a.md', 'linux.org']);

    expect(catalog.root).toBe('workspace');
    expect(catalog.bySlug.get('linux')).toBe('linux.org');
    // The file in `notes/` is still not a note, and is still reported.
    expect(catalog.listing).toContain('notes/a.md');
  });

  it('leaves the journal and the application’s own directory out of the adopted set', () => {
    const catalog = noteCatalog(['journal/2026/2026-10-31.org', '.orgdown/templates/a.org']);

    expect(catalog.root).toBe('notes');
    expect(catalog.paths).toEqual([]);
  });
});
