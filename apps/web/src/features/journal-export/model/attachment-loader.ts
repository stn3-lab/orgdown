import type { ExportAssetLoader } from '@orgdown/orgdown-export';
import type { AttachmentRepository } from '@/entities/attachment/api/attachment-repository';
import { blobBytes } from '@/shared/lib/storage/blob-bytes';

/**
 * Reads a workspace attachment the way the package formats need it (`F-OI-001`).
 *
 * The renderers turn text into text and know nothing about where a workspace
 * keeps its files (`ADR-0086`), so the bytes arrive from the one layer that can
 * read them. A picture that cannot be read answers `null`, and the document
 * keeps the label it was written with rather than a broken image.
 *
 * @param attachments - Attachment repository of the workspace being exported.
 * @returns A loader for the exporters.
 */
export const attachmentLoader =
  (attachments: AttachmentRepository): ExportAssetLoader =>
  async (path) => {
    const blob = await attachments.read(path);
    if (blob === null) {
      return null;
    }
    return {
      bytes: await blobBytes(blob),
      contentType: blob.type === '' ? 'application/octet-stream' : blob.type,
    };
  };
