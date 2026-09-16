/**
 * Minimal promise wrapper around the IndexedDB operations this app needs.
 *
 * Written by hand rather than pulling in a dependency: the surface is four
 * operations, and the behaviour needs to stay obvious.
 */

/**
 * Opens a database, creating the object store on first use.
 * @param databaseName - Database name.
 * @param storeName - Object store name.
 * @returns The open database.
 */
export const openKeyValueDatabase = (
  databaseName: string,
  storeName: string,
): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) {
        database.createObjectStore(storeName);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error(`Failed to open IndexedDB "${databaseName}".`));
  });

/**
 * Runs a request inside a transaction.
 * @param database - Open database.
 * @param storeName - Object store name.
 * @param mode - Transaction mode.
 * @param createRequest - Builds the request from the transaction's store.
 * @returns The request result.
 */
export const runRequest = <T>(
  database: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> =>
  new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = createRequest(transaction.objectStore(storeName));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error(`IndexedDB request failed in "${storeName}".`));
  });
