import { assertWorkspacePath, listPathsInDirectory, type StoragePort } from './types';

/**
 * In-memory adapter.
 *
 * Intended for tests and for previewing components in isolation; it holds
 * nothing once the tab is closed.
 *
 * @param initialFiles - Seed contents, keyed by file name.
 * @returns A storage port backed by a `Map`.
 */
export const createMemoryStorage = (
  initialFiles: Readonly<Record<string, string | Blob>> = {},
  /** Injectable clock, so a test can decide what "just now" means. */
  now: () => number = Date.now,
): StoragePort => {
  const files = new Map<string, string | Blob>(Object.entries(initialFiles));
  /*
   * Files a test seeded are as old as the carrier is; only what this session
   * wrote has a time, which is the same thing the browser carrier can say.
   */
  const written = new Map<string, number>();

  return {
    kind: 'memory',
    isSovereign: false,
    label: 'Memory',
    readText: (path) => {
      assertWorkspacePath(path);
      const value = files.get(path);
      return Promise.resolve(typeof value === 'string' ? value : null);
    },
    writeText: (path, text) => {
      assertWorkspacePath(path);
      files.set(path, text);
      written.set(path, now());
      return Promise.resolve();
    },
    readBytes: (path) => {
      assertWorkspacePath(path);
      const value = files.get(path);
      return Promise.resolve(value instanceof Blob ? value : null);
    },
    writeBytes: (path, blob) => {
      assertWorkspacePath(path);
      files.set(path, blob);
      written.set(path, now());
      return Promise.resolve();
    },
    remove: (path) => {
      assertWorkspacePath(path);
      files.delete(path);
      written.delete(path);
      return Promise.resolve();
    },
    modifiedAt: (path) => {
      assertWorkspacePath(path);
      return Promise.resolve(written.get(path) ?? null);
    },
    list: (directory) => Promise.resolve(listPathsInDirectory([...files.keys()], directory)),
  };
};
