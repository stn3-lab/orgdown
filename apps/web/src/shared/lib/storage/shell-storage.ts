/**
 * The workspace as the desktop shell hands it over (`ADR-0011`, `ADR-0039`).
 *
 * A browser reaches a folder through the File System Access API, whose design is
 * that the page never learns a path — the right trade for a page. The shell has
 * no such reason: it opened the folder through its own dialog, and the service
 * beside it needs the same path for capture, transcription and publishing. So the
 * window asks the shell to do the file work and one folder has one owner, instead
 * of the page and the service each choosing separately.
 *
 * Everything here is a thin translation of the shell's answers into the storage
 * port, deliberately: the interesting decisions live in the shell (where the
 * paths are checked) and in the caller (which carrier to use).
 */

import { StorageError, type StoragePort } from './types';
import { blobBytes } from './blob-bytes';

/** What the desktop shell tells the window about where it works. */
export interface ShellWorkspace {
  /** Absolute path. */
  readonly path: string;
  /** The folder's own name, for the interface to show. */
  readonly name: string;
}

/** The file surface the shell exposes, exactly as the preload spells it. */
export interface ShellWorkspaceBridge {
  /** The folder this installation works in, or `null` when none is chosen. */
  readonly read: () => Promise<ShellWorkspace | null>;
  /** Asks the user for a folder; `null` when they cancelled. */
  readonly choose: () => Promise<ShellWorkspace | null>;
  /**
   * The folders this installation has worked in (`F-OE-005` US3, `ADR-0252`).
   *
   * The current one is first and also named on its own, so a switcher does not
   * have to guess which entry it is standing on.
   */
  readonly recent: () => Promise<{
    readonly current: ShellWorkspace | null;
    readonly folders: readonly ShellWorkspace[];
  }>;
  /** Moves the whole application to one of them; `null` when it is not there. */
  readonly switchTo: (path: string) => Promise<ShellWorkspace | null>;
  readonly list: (directory?: string) => Promise<readonly string[]>;
  readonly readText: (path: string) => Promise<string | null>;
  readonly writeText: (path: string, text: string) => Promise<void>;
  readonly readBytes: (path: string) => Promise<Uint8Array | null>;
  readonly writeBytes: (path: string, bytes: Uint8Array) => Promise<void>;
  readonly remove: (path: string) => Promise<void>;
  readonly modifiedAt: (path: string) => Promise<number | null>;
  readonly fingerprint: () => Promise<string>;
}

/** What the shell puts on `window`, if it is there at all. */
interface ShellGlobal {
  readonly workspace?: ShellWorkspaceBridge;
}

/**
 * The shell's file surface, or `null` in a browser.
 *
 * Read from the global rather than imported, because the same bundle runs in
 * both shapes: an import would be a module the browser has to resolve and a
 * dependency the web build would have to carry.
 *
 * @param global - Object to read; `window` by default.
 * @returns The bridge, or `null`.
 */
export const shellWorkspace = (
  global: unknown = globalThis,
): ShellWorkspaceBridge | null => {
  const candidate = (global as { readonly orgdownShell?: ShellGlobal } | null)?.orgdownShell;
  const bridge = candidate?.workspace;
  return bridge === undefined ? null : bridge;
};

/**
 * Whether this window can open a folder through the shell.
 * @param global - Object to read; `window` by default.
 * @returns `true` when a bridge is there.
 */
export const isShellStorageAvailable = (global: unknown = globalThis): boolean =>
  shellWorkspace(global) !== null;

/**
 * Wraps the shell's file surface as a storage port.
 *
 * It reports itself as a **directory**, because that is what it is: a folder the
 * user owns, on their disk, readable by every other program they use. The
 * sovereignty promise (`ADR-0002` decision 4) is about the location, not about
 * which API reached it.
 *
 * @param bridge - The shell's file surface.
 * @param workspace - The folder it is pointed at.
 * @returns The storage port.
 */
export const createShellStorage = (
  bridge: ShellWorkspaceBridge,
  workspace: ShellWorkspace,
): StoragePort => {
  /** Runs a shell call, reporting a failure as a storage failure. */
  const through = async <T>(what: string, path: string, run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      throw new StorageError(`Could not ${what} "${path}" in ${workspace.name}.`, { cause: error });
    }
  };

  return {
    kind: 'directory',
    isSovereign: true,
    label: workspace.name,
    readText: (path) => through('read', path, () => bridge.readText(path)),
    writeText: (path, text) => through('write', path, () => bridge.writeText(path, text)),
    readBytes: async (path) => {
      const bytes = await through('read', path, () => bridge.readBytes(path));
      return bytes === null ? null : new Blob([bytes]);
    },
    writeBytes: (path, blob) =>
      through('write', path, async () => {
        bridge.writeBytes(path, await blobBytes(blob));
      }),
    remove: (path) => through('remove', path, () => bridge.remove(path)),
    modifiedAt: (path) => bridge.modifiedAt(path),
    fingerprint: () => bridge.fingerprint(),
    list: (directory) => bridge.list(directory),
  };
};
