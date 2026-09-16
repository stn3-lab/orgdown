import { openKeyValueDatabase, runRequest } from './indexeddb';
import { assertWorkspacePath, listPathsInDirectory, type StoragePort } from './types';

const DEFAULT_DATABASE_NAME = 'orgdown-workspace';
const FILE_STORE = 'files';

/**
 * What this carrier stores for a text file.
 *
 * The time is recorded here because the browser offers nothing to ask
 * afterwards: no file system, no stat (`ADR-0020`). Records written before this
 * existed are plain strings, and are read as "no time" rather than migrated —
 * guessing one would be worse than saying we do not know.
 */
export interface StoredText {
  readonly text: string;
  /** Milliseconds since the epoch. */
  readonly updatedAt?: number;
}

/**
 * Whether a stored value is a text record this version wrote.
 * @param value - Whatever the store held.
 * @returns `true` when it carries text.
 */
export const isStoredText = (value: unknown): value is StoredText =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { readonly text?: unknown }).text === 'string';

/**
 * The text of a stored value, in either shape this carrier ever wrote.
 * @param value - Whatever the store held.
 * @returns The text, or `null` when the record is not text.
 */
export const textOfStored = (value: unknown): string | null => {
  if (typeof value === 'string') {
    return value;
  }
  return isStoredText(value) ? value.text : null;
};

/**
 * The time a stored value was written, when it knows.
 * @param value - Whatever the store held.
 * @returns Milliseconds since the epoch, or `null` for an unknown or older record.
 */
export const updatedAtOfStored = (value: unknown): number | null =>
  isStoredText(value) && typeof value.updatedAt === 'number' ? value.updatedAt : null;

/**
 * Creates an IndexedDB-backed adapter.
 *
 * This is a cache and fallback, not a sovereign store: the browser may evict
 * it under storage pressure or when site data is cleared. The UI must say so
 * whenever this adapter is the only carrier (ADR-0002 decision 4).
 *
 * @param databaseName - Database to use; overridable for tests.
 * @returns A storage port backed by IndexedDB.
 */
export const createIndexedDbStorage = (
  databaseName: string = DEFAULT_DATABASE_NAME,
): StoragePort => {
  let databasePromise: Promise<IDBDatabase> | null = null;

  const database = (): Promise<IDBDatabase> => {
    databasePromise ??= openKeyValueDatabase(databaseName, FILE_STORE);
    return databasePromise;
  };

  return {
    kind: 'indexeddb',
    isSovereign: false,
    label: 'Browser storage',
    readText: async (path) => {
      assertWorkspacePath(path);
      const value = await runRequest<unknown>(await database(), FILE_STORE, 'readonly', (store) =>
        store.get(path),
      );
      // A plain string is what an older version of this carrier wrote.
      return textOfStored(value);
    },
    writeText: async (path, text) => {
      assertWorkspacePath(path);
      const record: StoredText = { text, updatedAt: Date.now() };
      await runRequest(await database(), FILE_STORE, 'readwrite', (store) =>
        store.put(record, path),
      );
    },
    readBytes: async (path) => {
      assertWorkspacePath(path);
      const value = await runRequest<unknown>(await database(), FILE_STORE, 'readonly', (store) =>
        store.get(path),
      );
      return value instanceof Blob ? value : null;
    },
    writeBytes: async (path, blob) => {
      assertWorkspacePath(path);
      // IndexedDB clones a Blob natively; storing bytes here would be slower
      // and would only add a conversion on the way back out.
      await runRequest(await database(), FILE_STORE, 'readwrite', (store) =>
        store.put(blob, path),
      );
    },
    remove: async (path) => {
      assertWorkspacePath(path);
      await runRequest(await database(), FILE_STORE, 'readwrite', (store) => store.delete(path));
    },
    modifiedAt: async (path) => {
      assertWorkspacePath(path);
      const value = await runRequest<unknown>(await database(), FILE_STORE, 'readonly', (store) =>
        store.get(path),
      );
      // A record written before this carrier kept times answers "unknown"
      // rather than pretending the file is from 1970 (`ADR-0020`).
      return updatedAtOfStored(value);
    },
    list: async (directory) => {
      const keys = await runRequest<IDBValidKey[]>(await database(), FILE_STORE, 'readonly', (store) =>
        store.getAllKeys(),
      );
      return listPathsInDirectory(keys.filter((key) => typeof key === 'string'), directory);
    },
  };
};

/**
 * Reports whether IndexedDB is usable in the current environment.
 * @returns `true` when the API is present.
 */
export const isIndexedDbAvailable = (): boolean =>
  typeof indexedDB !== 'undefined';
