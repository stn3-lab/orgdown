import { attachmentPath, noteAssetsPath } from '@orgdown/orgdown-core';
import {
  resolveWorkspacePath,
  type StoragePort,
} from '@/shared/lib/storage';

/** Where a link was written, when its path is relative to a document. */
export interface AttachmentReadOptions {
  /**
   * Workspace-relative path of the document holding the link.
   *
   * Org writes `file:image.png` relative to the file that contains it. The
   * option is absent for journal attachments, whose links are already rooted at
   * the workspace.
   */
  readonly relativeTo?: string | undefined;
}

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
  save(
    blob: Blob,
    extension: string,
    options?: { readonly noteId?: string },
  ): Promise<string>;
  /**
   * Reads a stored file.
   * @param path - Path from {@link save} or a `file:` link.
   * @param options - The document a relative link was written in.
   * @returns The contents, or `null` when the file is not there.
   */
  read(path: string, options?: AttachmentReadOptions): Promise<Blob | null>;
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
  save: async (blob, extension, options = {}) => {
    const globalPath = attachmentPath(createAttachmentId(), extension);
    const path =
      options.noteId === undefined
        ? globalPath
        : `${noteAssetsPath(options.noteId)}/${globalPath.slice(globalPath.lastIndexOf('/') + 1)}`;
    await storage.writeBytes(path, blob);
    return path;
  },

  read: async (path, options = {}) => {
    const candidates: string[] = [];

    if (options.relativeTo !== undefined) {
      const relative =
        storage.resolvePath === undefined
          ? resolveWorkspacePath(path, options.relativeTo)
          : await storage.resolvePath(path, options.relativeTo).catch(() => null);
      if (relative !== null) {
        candidates.push(relative);
      }
    }

    /*
     * Existing OrgDown attachments are rooted at the workspace. Try that form
     * after the document-relative one so Emacs-style links and our older links
     * both keep working.
     */
    const rooted = resolveWorkspacePath(path);
    if (rooted !== null && !candidates.includes(rooted)) {
      candidates.push(rooted);
    }

    for (const candidate of candidates) {
      try {
        const blob = await storage.readBytes(candidate);
        if (blob !== null) {
          return blob;
        }
      } catch {
        // A link can outlive the file it points at — a folder synced by hand, a
        // file the user deleted. That is a fact to show, not a crash.
      }
    }
    return null;
  },
});
