import type { DirectoryHandleLike } from './directory-storage';
import { openKeyValueDatabase, runRequest } from './indexeddb';
import { isIndexedDbAvailable } from './indexeddb-storage';

const DATABASE_NAME = 'orgdown-workspace-handles';
const STORE_NAME = 'handles';
const ROOT_HANDLE_KEY = 'root';

/**
 * Reads the directory handle granted in a previous session.
 *
 * Handles are structured-cloneable, so IndexedDB can persist them. A restored
 * handle still needs a permission check before use; that is the caller's job.
 *
 * @returns The stored handle, or `null` when none is available.
 */
export const readStoredDirectoryHandle = async (): Promise<DirectoryHandleLike | null> => {
  if (!isIndexedDbAvailable()) {
    return null;
  }
  try {
    const database = await openKeyValueDatabase(DATABASE_NAME, STORE_NAME);
    const handle = await runRequest<DirectoryHandleLike | undefined>(
      database,
      STORE_NAME,
      'readonly',
      (store) => store.get(ROOT_HANDLE_KEY) as IDBRequest<DirectoryHandleLike | undefined>,
    );
    return handle ?? null;
  } catch {
    return null;
  }
};

/**
 * Remembers a directory handle for the next session.
 * @param handle - Handle chosen by the user.
 */
export const storeDirectoryHandle = async (handle: DirectoryHandleLike): Promise<void> => {
  if (!isIndexedDbAvailable()) {
    return;
  }
  const database = await openKeyValueDatabase(DATABASE_NAME, STORE_NAME);
  await runRequest(database, STORE_NAME, 'readwrite', (store) =>
    store.put(handle, ROOT_HANDLE_KEY),
  );
};
