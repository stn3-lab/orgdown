import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from './memory-storage';
import {
  assertWorkspacePath,
  listPathsInDirectory,
  resolveWorkspacePath,
  StorageError,
} from './types';

describe('assertWorkspacePath', () => {
  it('accepts nested relative paths', () => {
    expect(() => assertWorkspacePath('journal/2026/2026-09-07.org')).not.toThrow();
    expect(() => assertWorkspacePath('inbox.org')).not.toThrow();
  });

  it('rejects paths that could escape the workspace root', () => {
    for (const path of ['', '/etc/passwd', 'journal/../../secret', 'journal//x.org', 'a\\b.org']) {
      expect(() => assertWorkspacePath(path)).toThrow(StorageError);
    }
  });
});

describe('resolveWorkspacePath', () => {
  it('resolves links beside the document that wrote them', () => {
    expect(resolveWorkspacePath('image.png', 'notes/2026/entry.org')).toBe(
      'notes/2026/image.png',
    );
    expect(resolveWorkspacePath('./assets/image.png', 'notes/2026/entry.org')).toBe(
      'notes/2026/assets/image.png',
    );
    expect(resolveWorkspacePath('../shared/image.png', 'notes/2026/entry.org')).toBe(
      'notes/shared/image.png',
    );
  });

  it('rejects a relative path that climbs outside the workspace', () => {
    expect(resolveWorkspacePath('../../image.png', 'notes/entry.org')).toBeNull();
    expect(resolveWorkspacePath('/image.png', 'notes/entry.org')).toBeNull();
    expect(resolveWorkspacePath('image.png', '../notes/entry.org')).toBeNull();
  });
});

describe('listPathsInDirectory', () => {
  const paths = [
    'journal/2026/2026-09-07.org',
    'journal/2026/2026-08-31.org',
    'journal-summary.org',
    'journal/README.md',
    'notes/a.org',
  ];

  it('returns the whole workspace sorted when no directory is given', () => {
    expect(listPathsInDirectory(paths)).toEqual([
      'journal-summary.org',
      'journal/2026/2026-08-31.org',
      'journal/2026/2026-09-07.org',
      'journal/README.md',
      'notes/a.org',
    ]);
  });

  it('scopes to a directory without matching a sibling prefix', () => {
    // The naive `startsWith('journal')` bug would also return journal-summary.org.
    const result = listPathsInDirectory(paths, 'journal');

    expect(result).toEqual([
      'journal/2026/2026-08-31.org',
      'journal/2026/2026-09-07.org',
      'journal/README.md',
    ]);
  });

  it('enumerates a nested directory', () => {
    expect(listPathsInDirectory(paths, 'journal/2026')).toEqual([
      'journal/2026/2026-08-31.org',
      'journal/2026/2026-09-07.org',
    ]);
  });

  it('returns nothing for an unknown directory', () => {
    expect(listPathsInDirectory(paths, 'archive')).toEqual([]);
  });
});

describe('createMemoryStorage', () => {
  it('round-trips nested documents and lists by directory', async () => {
    const storage = createMemoryStorage();

    await storage.writeText('journal/2026/2026-09-07.org', '#+TITLE: Week');
    await storage.writeText('journal/2026/2026-08-31.org', '#+TITLE: Previous');
    await storage.writeText('notes/a.org', 'note');

    await expect(storage.readText('journal/2026/2026-09-07.org')).resolves.toBe('#+TITLE: Week');
    await expect(storage.list('journal/2026')).resolves.toEqual([
      'journal/2026/2026-08-31.org',
      'journal/2026/2026-09-07.org',
    ]);
    await expect(storage.list()).resolves.toHaveLength(3);
  });

  it('reports a missing document as null rather than throwing', async () => {
    await expect(createMemoryStorage().readText('journal/2026/2026-09-07.org')).resolves.toBeNull();
  });
});
