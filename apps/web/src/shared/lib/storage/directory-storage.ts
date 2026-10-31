import { isFingerprintSubject } from '@orgdown/orgdown-core';
import {
  assertWorkspacePath,
  normaliseWorkspaceDirectory,
  StorageError,
  type StoragePort,
} from './types';

/**
 * Structural types for the File System Access API.
 *
 * Declared locally rather than relying on `lib.dom`, so the adapter stays
 * compilable on environments whose TypeScript version has not caught up with
 * the specification, and so the exact surface we depend on is explicit.
 */
interface WritableLike {
  write(data: string | Blob): Promise<void>;
  close(): Promise<void>;
}

interface FileHandleLike {
  /** The file's bytes. A real handle answers with a `File`, which is a `Blob`. */
  getFile(): Promise<StoredFile>;
  createWritable(): Promise<WritableLike>;
}

/**
 * A file as the File System Access API hands it over.
 *
 * A `File` is a `Blob` with a name and a modification time, and the second is
 * what makes edits made outside the application visible (`F-DP-005`): the API
 * has no change event, so a watcher compares these stamps instead.
 */
export interface StoredFile extends Blob {
  /** Milliseconds since the epoch, as the platform reports it. */
  readonly lastModified?: number;
}

/**
 * How long a fingerprint may go stale.
 *
 * Polling is the only option the platform offers, and every text file has to be
 * asked for its stamp, so this interval is a compromise between noticing an
 * edit made in another editor and walking the folder for nothing. The cases
 * that matter most — coming back to the tab, focusing the window — are caught
 * by events rather than by this timer.
 */
export const WATCH_INTERVAL_MS = 15_000;

/** One entry yielded by a directory listing. */
interface DirectoryEntryLike {
  readonly name: string;
  readonly kind: 'file' | 'directory';
}

export interface DirectoryHandleLike {
  readonly name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  getDirectoryHandle?(
    name: string,
    options?: { create?: boolean },
  ): Promise<DirectoryHandleLike>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  values(): AsyncIterableIterator<DirectoryEntryLike>;
  queryPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
}

/** A `window` that may expose the directory picker. */
type WindowWithDirectoryPicker = Window & {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandleLike>;
};

/**
 * Reports whether a real user-chosen directory can be used.
 * @returns `true` when the File System Access API is available.
 */
export const isDirectoryStorageSupported = (): boolean =>
  typeof window !== 'undefined' &&
  typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function';

/**
 * Asks the user to pick a workspace directory.
 *
 * Must be called from a user gesture; browsers reject it otherwise.
 *
 * @returns The chosen directory handle, or `null` when the user cancels.
 */
export const pickWorkspaceDirectory = async (): Promise<DirectoryHandleLike | null> => {
  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
  if (picker === undefined) {
    return null;
  }
  try {
    return await picker({ mode: 'readwrite' });
  } catch {
    // The picker throws an AbortError when the user dismisses the dialog.
    return null;
  }
};

/**
 * Checks whether write access was already granted for a stored handle.
 * @param handle - Previously granted directory handle.
 * @returns `true` when the handle can be used without prompting again.
 */
export const hasWritePermission = async (handle: DirectoryHandleLike): Promise<boolean> => {
  if (typeof handle.queryPermission !== 'function') {
    return false;
  }
  return (await handle.queryPermission({ mode: 'readwrite' })) === 'granted';
};

/**
 * Creates an adapter over a real directory.
 *
 * Writes go through `createWritable()`, which the browser implements as a swap
 * file committed on `close()`, giving the atomic replace behaviour the port
 * requires.
 *
 * @param handle - Directory handle obtained from {@link pickWorkspaceDirectory}.
 * @returns A storage port backed by the user's file system.
 */
export const createDirectoryStorage = (handle: DirectoryHandleLike): StoragePort => {
  /**
   * Walks to a path's parent directory.
   *
   * The File System Access API takes one *name* per call, never a path, so
   * `journal/2026/2026-09-14.org` has to be resolved directory by directory.
   * Without this, anything below the workspace root — every journal bucket, and
   * every attachment — could not be written at all.
   *
   * @param path - Workspace-relative file path.
   * @param options - Whether missing directories should be created.
   * @returns The parent directory handle, or `null` when it does not exist.
   */
  const parentDirectory = async (
    path: string,
    options: { readonly create: boolean },
  ): Promise<DirectoryHandleLike | null> => {
    assertWorkspacePath(path);
    const segments = path.split('/').slice(0, -1);
    let current = handle;

    for (const segment of segments) {
      if (current.getDirectoryHandle === undefined) {
        return null;
      }
      try {
        current = await current.getDirectoryHandle(segment);
      } catch (error) {
        if (!options.create) {
          return null;
        }
        if (error instanceof DOMException && error.name !== 'NotFoundError') {
          throw error;
        }
        current = await createDirectory(current, segment);
      }
    }

    return current;
  };

  /**
   * Creates a directory through a handle that may not offer creation.
   * @param parent - Directory to create inside.
   * @param name - Name of the new directory.
   * @returns The new directory handle.
   */
  const createDirectory = async (
    parent: DirectoryHandleLike,
    name: string,
  ): Promise<DirectoryHandleLike> => {
    const create = parent.getDirectoryHandle;
    if (create === undefined) {
      throw new StorageError(`Could not create the directory "${name}".`);
    }
    return create.call(parent, name, { create: true });
  };

  /**
   * Resolves a file handle, creating the directories above it when asked.
   * @param path - Workspace-relative file path.
   * @param options - Whether a missing file (and its directories) may be created.
   * @returns The file handle.
   */
  const fileHandle = async (
    path: string,
    options: { create?: boolean } = {},
  ): Promise<FileHandleLike> => {
    const create = options.create === true;
    const parent = await parentDirectory(path, { create });
    if (parent === null) {
      throw new StorageError(`Could not find the directory for "${path}".`);
    }
    const name = path.slice(path.lastIndexOf('/') + 1);
    return parent.getFileHandle(name, options);
  };

  const walk = async (directory: DirectoryHandleLike, prefix: string): Promise<string[]> => {
    const paths: string[] = [];
    for await (const entry of directory.values()) {
      const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.kind === 'file') {
        paths.push(path);
        continue;
      }
      if (directory.getDirectoryHandle === undefined) {
        continue;
      }
      const child = await directory.getDirectoryHandle(entry.name);
      paths.push(...(await walk(child, path)));
    }
    return paths;
  };

  const directoryHandle = async (directory: string): Promise<DirectoryHandleLike | null> => {
    let current = handle;
    for (const segment of normaliseWorkspaceDirectory(directory).split('/')) {
      if (current.getDirectoryHandle === undefined) {
        return null;
      }
      try {
        current = await current.getDirectoryHandle(segment);
      } catch {
        return null;
      }
    }
    return current;
  };

  return {
    kind: 'directory',
    isSovereign: true,
    label: handle.name,
    readText: async (path) => {
      // Validated before the read: a path that may not be used is an error, not
      // an absent file, and the catch below must not blur the two.
      assertWorkspacePath(path);
      try {
        const file = await (await fileHandle(path)).getFile();
        return await file.text();
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') {
          return null;
        }
        if (error instanceof StorageError) {
          // A missing parent directory is a missing file, not a failure.
          return null;
        }
        throw new StorageError(`Could not read "${path}" from ${handle.name}.`, { cause: error });
      }
    },
    writeText: async (path, text) => {
      assertWorkspacePath(path);
      try {
        const writable = await (await fileHandle(path, { create: true })).createWritable();
        await writable.write(text);
        await writable.close();
      } catch (error) {
        throw new StorageError(`Could not write "${path}" to ${handle.name}.`, { cause: error });
      }
    },
    readBytes: async (path) => {
      assertWorkspacePath(path);
      try {
        return await (await fileHandle(path)).getFile();
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') {
          return null;
        }
        if (error instanceof StorageError) {
          // A missing parent directory is a missing file, not a failure.
          return null;
        }
        throw new StorageError(`Could not read "${path}" from ${handle.name}.`, { cause: error });
      }
    },
    writeBytes: async (path, blob) => {
      assertWorkspacePath(path);
      try {
        const writable = await (await fileHandle(path, { create: true })).createWritable();
        await writable.write(blob);
        await writable.close();
      } catch (error) {
        throw new StorageError(`Could not write "${path}" to ${handle.name}.`, { cause: error });
      }
    },
    remove: async (path) => {
      assertWorkspacePath(path);
      try {
        const parent = await parentDirectory(path, { create: false });
        if (parent === null) {
          return;
        }
        await parent.removeEntry(path.slice(path.lastIndexOf('/') + 1));
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') {
          return;
        }
        throw new StorageError(`Could not delete "${path}" from ${handle.name}.`, { cause: error });
      }
    },
    list: async (directory) => {
      const from = directory === undefined ? handle : await directoryHandle(directory);
      if (from === null) {
        return [];
      }
      const paths = await walk(from, '');
      const prefix = directory === undefined ? '' : `${normaliseWorkspaceDirectory(directory)}/`;
      return paths.map((path) => `${prefix}${path}`).sort();
    },
    modifiedAt: async (path) => {
      assertWorkspacePath(path);
      /*
       * Asked of the file itself, so an edit made in Emacs counts — which is
       * the only honest answer for a folder other programs write (`ADR-0020`).
       */
      try {
        const file = await (await fileHandle(path)).getFile();
        return file.lastModified ?? null;
      } catch {
        // Gone, unreadable, or never written: no time is not an error.
        return null;
      }
    },
    fingerprint: async () => {
      /*
       * Only the text is stamped. An attachment dropped in from outside still
       * needs a reload to appear, and reading a stamp for every screenshot in
       * the folder every fifteen seconds would cost more than it is worth —
       * while the entries and notes are what a day of editing in Emacs changes.
       * `.orgdown/` is this application's own state and is left out, or every
       * save would look like somebody else's (`ADR-0294`).
       */
      const paths = (await walk(handle, '')).filter(isFingerprintSubject);
      const stamps = await Promise.all(
        paths.map(async (path) => {
          try {
            const file = await (await fileHandle(path)).getFile();
            return `${path}:${file.lastModified ?? 0}:${file.size}`;
          } catch {
            // A file that vanished between the listing and the stamp is not an
            // error: the next fingerprint simply will not mention it.
            return `${path}:missing`;
          }
        }),
      );

      return stamps.sort().join('\n');
    },
  };
};
