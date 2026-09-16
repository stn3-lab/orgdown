/**
 * The workspace as a zip of its own files (`F-OI-001`, `F-DP-006`).
 *
 * The application has two ways out already, and both are *reports*: notes
 * rendered as Markdown or HTML, a journal rendered as a book, a document printed
 * to PDF. This is the third shape and the only one that is not a rendering —
 * **the files themselves**, each at the path it has in the workspace, byte for
 * byte, so unpacking the archive gives a workspace back: open it in Emacs, open
 * a different editor, or open it here again (`ADR-0002`: the text is the truth,
 * and this is what taking it with you means).
 *
 * Two rules, and both are about not deciding anything on the user's behalf:
 *
 * * **the paths are the workspace's paths.** A flat list of rendered documents
 *   loses the structure every other part of this product is built on — the
 *   journal's buckets (`ADR-0007`), the notes directory, the attachments a note
 *   points at. Unzipping over an empty folder has to be the same workspace.
 * * **the bytes are the bytes.** Nothing is re-encoded or normalised: a
 *   transcription of the user's own writing that has been through an encoder is
 *   no longer their file, and an image or a recording has no text to re-encode
 *   at all.
 *
 * What is *not* in it is the application's own state — `.orgdown/` holds
 * settings, plugin configuration and caches, which are configuration rather than
 * writing (and can hold a token). The caller decides that; this module only
 * packs what it is handed.
 */

import { zipEntries, type ZipEntry } from './zip.ts';

/** One file of the workspace, as the archive carries it. */
export interface WorkspaceArchiveFile {
  /** Workspace-relative path, which is also the archive's path for it. */
  readonly path: string;
  /** The file's bytes, exactly as they were read. */
  readonly bytes: Uint8Array;
}

/** How the archive is written. */
export interface WorkspaceArchiveOptions {
  /**
   * A folder to put everything inside, or `''`/absent for the top level.
   *
   * The caller uses it when the archive is *an attachment to something else*
   * rather than the thing itself; an export of the workspace leaves it out, so
   * that unpacking puts `notes/` and `journal/` where they belong.
   */
  readonly folder?: string | undefined;
}

/**
 * Builds the archive.
 *
 * Entries are sorted by path so that the same workspace produces the same
 * archive however the carrier happened to enumerate it — `zip.ts` already fixes
 * the timestamps for the same reason.
 *
 * @param files - The files to carry.
 * @param options - Where to nest them, if anywhere.
 * @returns The archive's bytes.
 */
export const buildWorkspaceArchive = async (
  files: readonly WorkspaceArchiveFile[],
  options: WorkspaceArchiveOptions = {},
): Promise<Uint8Array> => {
  const folder = options.folder ?? '';
  const prefix = folder === '' ? '' : `${folder.replace(/\/+$/u, '')}/`;
  const entries: readonly ZipEntry[] = [...files]
    .sort((left, right) => left.path.localeCompare(right.path))
    .map((file) => ({ path: `${prefix}${file.path}`, bytes: file.bytes }));
  return zipEntries(entries);
};
