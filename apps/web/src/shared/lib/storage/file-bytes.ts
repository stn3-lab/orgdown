import type { StoragePort } from './types';
import { blobBytes } from './blob-bytes';

/**
 * A file's bytes, whichever way the carrier happens to hold it.
 *
 * `StoragePort` has two readers because a carrier has two shapes of file: text
 * (`readText`) and anything else (`readBytes`) — the browser carriers store one
 * or the other, and **`readBytes` answers `null` for a file that was written as
 * text**. That is a real asymmetry rather than an oversight (a note is a string
 * everywhere in this application), but it means "give me this file's bytes" has
 * no single port call, and a caller that assumes one silently loses the other
 * half: the first version of the workspace export read `readBytes` for every
 * file and produced an archive of attachments only (`ADR-0180`).
 *
 * So the two answers are one question here. A text file becomes the UTF-8 bytes
 * it was written as, which is what it was decoded from, so the round trip is
 * byte-for-byte; a binary file is its own bytes, untouched.
 *
 * @param storage - The workspace carrier.
 * @param path - Workspace-relative path.
 * @returns The bytes, or `null` when the file is not there at all.
 */
export const readFileBytes = async (
  storage: StoragePort,
  path: string,
): Promise<Uint8Array | null> => {
  const blob = await storage.readBytes(path).catch(() => null);
  if (blob !== null) {
    return blobBytes(blob);
  }
  const text = await storage.readText(path).catch(() => null);
  return text === null ? null : new TextEncoder().encode(text);
};
