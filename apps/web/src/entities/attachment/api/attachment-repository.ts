import { attachmentPath } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';

/**
 * Stored files that notes point at (`F-CI-002`, `F-CI-005`).
 *
 * An attachment is not a document: nothing parses it, nothing rewrites it, and
 * it is written once and read many times. It still lives inside the workspace,
 * so it travels with the notes and is copied by the same backup a user makes of
 * the folder (`ADR-0002`).
 */
export interface AttachmentRepository {
  /**
   * Stores a file and answers where it landed.
   * @param blob - Contents.
   * @param extension - Extension without a dot, taken from the media type.
   * @returns The workspace-relative path.
   */
  save(blob: Blob, extension: string): Promise<string>;
  /**
   * Reads a stored file.
   * @param path - Workspace-relative path from {@link save} or a `file:` link.
   * @returns The contents, or `null` when the file is not there.
   */
  read(path: string): Promise<Blob | null>;
}

/** Identifier for a new attachment. */
const createAttachmentId = (): string => {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi !== undefined && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
};

/**
 * Creates the attachment repository.
 * @param storage - Workspace carrier.
 * @returns The repository.
 */
export const createAttachmentRepository = (storage: StoragePort): AttachmentRepository => ({
  save: async (blob, extension) => {
    const path = attachmentPath(createAttachmentId(), extension);
    await storage.writeBytes(path, blob);
    return path;
  },

  read: async (path) => {
    try {
      return await storage.readBytes(path);
    } catch {
      // A link can outlive the file it points at — a folder synced by hand, a
      // file the user deleted. That is a fact to show, not a crash.
      return null;
    }
  },
});
