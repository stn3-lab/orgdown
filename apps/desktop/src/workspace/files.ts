/**
 * The folder, as the window reads it (`ADR-0011`, `ADR-0039`).
 *
 * A browser reaches a folder through the File System Access API, whose whole
 * design is that the page never learns a *path* — and that is the right trade for
 * a web page. A shell has no such reason: it is the program the user installed,
 * it opened the folder through its own dialog, and the service beside it needs
 * the same path for capture, transcription and publishing. So the window asks the
 * shell to do the file work, and the workspace is one folder with one owner
 * instead of two halves guessing at each other.
 *
 * Everything here is deliberately dull and complete: the paths are checked
 * against escaping the root, text writes go through a temporary file so a crash
 * cannot leave half a document, and a missing file is `null` rather than an
 * error, because "not written yet" is the ordinary state of a workspace.
 */

import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { isFingerprintSubject } from '@orgdown/orgdown-core';

/**
 * Turns a workspace-relative path into an absolute one, or refuses.
 *
 * The same rule the browser adapters enforce (`shared/lib/storage/types.ts`):
 * a path that could leave the workspace is not a path this product has a name
 * for. Refusing here as well is not redundancy — the shell is the process that
 * would actually do the damage.
 *
 * @param root - Workspace root.
 * @param path - Workspace-relative path.
 * @returns The absolute path.
 * @throws {Error} When the path is empty, absolute, or escapes the root.
 */
export const resolveInsideWorkspace = (root: string, path: string): string => {
  if (path.trim() === '') {
    throw new Error('Workspace path must not be empty.');
  }
  if (path.startsWith('/') || path.includes('\\')) {
    throw new Error(`Workspace path must be relative and use "/": "${path}".`);
  }
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new Error(`Unsupported segment in workspace path: "${path}".`);
    }
  }

  const absolute = resolve(root, path);
  const base = resolve(root);
  if (absolute !== base && !absolute.startsWith(`${base}${sep}`)) {
    throw new Error(`Path escapes the workspace: "${path}".`);
  }
  return absolute;
};

/** Whether an error means "there is no such file", which is not a failure. */
const isMissing = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { readonly code?: string }).code === 'ENOENT';

/**
 * Returns a temporary path no concurrent writer can share.
 *
 * Atomic replacement needs a sibling file so `rename` stays on one volume.
 * A fixed suffix is not enough: two writes to the same document would race,
 * and one rename would make the other fail with ENOENT.
 *
 * @param target - Absolute destination path.
 * @returns A unique temporary path beside the destination.
 */
const temporaryPathFor = (target: string): string =>
  `${target}.${String(process.pid)}.${randomUUID()}.orgdown-tmp`;

/**
 * Lists every file below a directory, recursively.
 * @param root - Workspace root.
 * @param directory - Directory relative to the root; omit for the whole folder.
 * @returns Workspace-relative file paths, sorted.
 */
export const listWorkspaceFiles = async (
  root: string,
  directory?: string,
): Promise<readonly string[]> => {
  const from = directory === undefined ? root : resolveInsideWorkspace(root, directory);

  const walk = async (at: string, prefix: string): Promise<readonly string[]> => {
    let entries;
    try {
      entries = await readdir(at, { withFileTypes: true });
    } catch {
      // A workspace with no notes yet is a normal workspace.
      return [];
    }

    const found: string[] = [];
    for (const entry of entries) {
      const path = `${prefix}${entry.name}`;
      if (entry.isDirectory()) {
        found.push(...(await walk(join(at, entry.name), `${path}/`)));
      } else if (entry.isFile()) {
        found.push(path);
      }
    }
    return found;
  };

  const prefix = directory === undefined ? '' : `${directory.replace(/\/$/, '')}/`;
  return [...(await walk(from, prefix))].sort();
};

/**
 * Reads a text document.
 * @param root - Workspace root.
 * @param path - Workspace-relative path.
 * @returns The contents, or `null` when it does not exist.
 */
export const readWorkspaceText = async (
  root: string,
  path: string,
): Promise<string | null> => {
  try {
    return await readFile(resolveInsideWorkspace(root, path), 'utf8');
  } catch (error) {
    if (isMissing(error)) {
      return null;
    }
    throw error;
  }
};

/**
 * Writes a text document atomically.
 *
 * Through a temporary file beside the target and then a rename, so a reader —
 * Emacs, a syncing folder, the next poll of this very window — never sees half a
 * document. The storage port promises this, and the shell is where a promise of
 * that kind has to be kept.
 *
 * @param root - Workspace root.
 * @param path - Workspace-relative path.
 * @param text - Full contents.
 */
export const writeWorkspaceText = async (
  root: string,
  path: string,
  text: string,
): Promise<void> => {
  const target = resolveInsideWorkspace(root, path);
  const directory = dirname(target);
  await mkdir(directory, { recursive: true });
  const temporary = temporaryPathFor(target);
  try {
    await writeFile(temporary, text, 'utf8');
    await rename(temporary, target);
  } catch (error) {
    // Cleanup is best effort; the write error is the one the caller needs.
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
};

/**
 * Reads a file that is not text — an attachment.
 * @param root - Workspace root.
 * @param path - Workspace-relative path.
 * @returns The bytes, or `null` when it does not exist.
 */
export const readWorkspaceBytes = async (
  root: string,
  path: string,
): Promise<Uint8Array | null> => {
  try {
    return await readFile(resolveInsideWorkspace(root, path));
  } catch (error) {
    if (isMissing(error)) {
      return null;
    }
    throw error;
  }
};

/**
 * Writes a file that is not text, atomically.
 * @param root - Workspace root.
 * @param path - Workspace-relative path.
 * @param bytes - Contents to store.
 */
export const writeWorkspaceBytes = async (
  root: string,
  path: string,
  bytes: Uint8Array,
): Promise<void> => {
  const target = resolveInsideWorkspace(root, path);
  await mkdir(dirname(target), { recursive: true });
  const temporary = temporaryPathFor(target);
  try {
    await writeFile(temporary, bytes);
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
};

/**
 * Deletes a file.
 * @param root - Workspace root.
 * @param path - Workspace-relative path.
 */
export const removeWorkspaceFile = async (root: string, path: string): Promise<void> => {
  try {
    await unlink(resolveInsideWorkspace(root, path));
  } catch (error) {
    if (!isMissing(error)) {
      throw error;
    }
  }
};

/**
 * When a file was last written.
 * @param root - Workspace root.
 * @param path - Workspace-relative path.
 * @returns Milliseconds since the epoch, or `null` when it does not exist.
 */
export const workspaceFileMtime = async (
  root: string,
  path: string,
): Promise<number | null> => {
  try {
    return (await stat(resolveInsideWorkspace(root, path))).mtimeMs;
  } catch {
    // Gone or unreadable: no time is not an error (`F-OE-005`).
    return null;
  }
};

/**
 * A cheap signature of the workspace's text.
 *
 * Path, size and modification time of every `.org` file — the same set the
 * browser's directory adapter stamps, and the same reason: the entries and notes
 * are what an evening in Emacs changes, while a screenshot that arrived from
 * outside costs more to stamp than it is worth (`F-DP-005`).
 *
 * `.orgdown/` is left out: settings and version snapshots are this
 * application's own state, and stamping them made every save look like a change
 * made elsewhere (`ADR-0294`).
 *
 * @param root - Workspace root.
 * @returns A string to compare between polls.
 */
export const workspaceFingerprint = async (root: string): Promise<string> => {
  const paths = (await listWorkspaceFiles(root)).filter(isFingerprintSubject);
  const stamps = await Promise.all(
    paths.map(async (path) => {
      try {
        const stats = await stat(resolveInsideWorkspace(root, path));
        return `${path}:${Math.round(stats.mtimeMs)}:${stats.size}`;
      } catch {
        return `${path}:missing`;
      }
    }),
  );
  return stamps.sort().join('\n');
};

/**
 * A stable name for what the fingerprint found.
 *
 * Returned rather than the string itself so a change is cheap to compare and
 * impossible to log by accident: the stamps are a list of every file in
 * somebody's workspace.
 *
 * @param root - Workspace root.
 * @returns A digest of the fingerprint.
 */
export const workspaceFingerprintDigest = async (root: string): Promise<string> =>
  createHash('sha1').update(await workspaceFingerprint(root)).digest('hex');
