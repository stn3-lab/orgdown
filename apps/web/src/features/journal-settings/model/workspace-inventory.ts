import {
  ATTACHMENTS_DIRECTORY,
  JOURNAL_DIRECTORY,
  noteCatalog,
} from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';

/** What the settings page can count without opening a document. */
export interface WorkspaceInventory {
  /** Journal bucket files, excluding the attachments stored below them. */
  readonly journalFiles: number;
  /** Notes in this workspace, including an adopted flat folder. */
  readonly notes: number;
  /** Stored images, recordings and other files below the attachments folder. */
  readonly attachments: number;
}

/**
 * Counts the three kinds of object settings names.
 *
 * The listing is the source: no cached index is consulted, and the journal's
 * attachment subtree is not counted twice as a journal file. A failure is left
 * to the caller instead of being rendered as a confident zero.
 *
 * @param storage - Workspace carrier.
 * @returns The file counts.
 */
export const readWorkspaceInventory = async (
  storage: StoragePort,
): Promise<WorkspaceInventory> => {
  const paths = await storage.list();
  const journalPrefix = `${JOURNAL_DIRECTORY}/`;
  const attachmentPrefix = `${ATTACHMENTS_DIRECTORY}/`;

  return {
    journalFiles: paths.filter(
      (path) => path.startsWith(journalPrefix) && !path.startsWith(attachmentPrefix),
    ).length,
    notes: noteCatalog(paths).paths.length,
    attachments: paths.filter((path) => path.startsWith(attachmentPrefix)).length,
  };
};
