import { JOURNAL_DIRECTORY, NOTE_DIRECTORY, noteCatalog } from '@orgdown/orgdown-core';
import type { WorkspaceArchiveFile } from '@orgdown/orgdown-export';
import type { StoragePort } from '@/shared/lib/storage';
import { readFileBytes } from '@/shared/lib/storage/file-bytes';

/**
 * Which files are the user's own writing (`F-OI-001`, `F-DP-006`).
 *
 * An export that takes the workspace with it has to answer one question — what
 * belongs to the user — and the answer is the two directories this product
 * writes their writing into: `notes/` (one file per note) and `journal/` (the
 * buckets, `ADR-0007`, and the `journal/attachments/` they point at).
 *
 * **`.orgdown/` is not writing.** It holds settings, plugin configuration,
 * caches and the memory files a feature keeps beside the workspace — facts
 * *about* the writing rather than the writing itself (`ADR-0002`), and the one
 * place in a workspace that can hold a token. An export that carried it would be
 * shipping configuration, and one that carried a token would be a leak the user
 * did not ask for.
 *
 * The rule is a list rather than a filter, so a file nobody thought of is left
 * out by default: an export that guesses is an export that leaks.
 */

/** Directories whose files are the user's own. */
const OWN_DIRECTORIES: readonly string[] = [NOTE_DIRECTORY, JOURNAL_DIRECTORY];

/**
 * Whether a path is one of the user's own files.
 *
 * @param path - Workspace-relative path.
 * @returns `true` when an export should carry it.
 */
export const isOwnFile = (path: string): boolean =>
  OWN_DIRECTORIES.some(
    (directory) => path === directory || path.startsWith(`${directory}/`),
  );

/** What the export found, and what it could not read. */
export interface WorkspaceFiles {
  /** The files, in path order. */
  readonly files: readonly WorkspaceArchiveFile[];
  /**
   * Paths that were listed but could not be read.
   *
   * Reported rather than dropped: an export that quietly leaves a file out is
   * the one failure a user cannot notice until it matters.
   */
  readonly unreadable: readonly string[];
}

/**
 * Reads the workspace's own files, byte for byte.
 *
 * Bytes rather than text on purpose: unpacking the archive has to give the
 * workspace back, and a file that went through a decoder is no longer the file —
 * an image has no text at all, and a note written on another platform may not be
 * what a UTF-8 round trip returns.
 *
 * @param storage - The workspace carrier.
 * @returns The files, and whichever listed paths could not be read.
 */
export const readWorkspaceFiles = async (storage: StoragePort): Promise<WorkspaceFiles> => {
  const listing = await storage.list();
  /*
   * An adopted workspace keeps the user's notes where they were written
   * (`ADR-0293`), so "the two directories" is not the whole of what belongs to
   * them: the notes core found are theirs too, wherever they are. Asking the
   * same question the application itself asks is what keeps an export of such a
   * workspace from being an export of nothing.
   */
  const owned = new Set(listing.filter(isOwnFile));
  for (const path of noteCatalog(listing).paths) {
    owned.add(path);
  }
  const listed = [...owned].sort((left, right) => left.localeCompare(right));

  const files: WorkspaceArchiveFile[] = [];
  const unreadable: string[] = [];
  for (const path of listed) {
    const bytes = await readFileBytes(storage, path);
    if (bytes === null) {
      unreadable.push(path);
      continue;
    }
    files.push({ path, bytes });
  }

  return { files, unreadable };
};
