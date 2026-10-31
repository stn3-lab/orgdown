/**
 * Which writes this window made (`ADR-0294`).
 *
 * The outside-change watch compares a fingerprint of the folder between polls,
 * and a fingerprint cannot say who wrote. A save made here changes the same
 * stamps an evening in Emacs would, so the watch would report the writer's own
 * work back to them — "it changed elsewhere" a few seconds after they typed.
 *
 * Counting writes through the carrier is the other half of the answer. The
 * watch reads the count with each fingerprint; a difference seen after a write
 * from here is not news, and is taken as the new baseline in silence. A
 * difference seen with no write of ours in between is somebody else's, which is
 * the one thing the notice is for.
 *
 * The count is per carrier and lives in a weak map: a workspace that is
 * replaced (another folder, a seeded demo) starts from zero, and nothing here
 * outlives the carrier it describes.
 */

import type { StoragePort } from '@/shared/lib/storage';

const counts = new WeakMap<StoragePort, number>();

/**
 * How many writes this carrier has taken from this window.
 *
 * @param storage - Workspace carrier.
 * @returns A number that only grows; compare two readings to see a write.
 */
export const ownWritesOf = (storage: StoragePort): number => counts.get(storage) ?? 0;

/**
 * Records that a write through a carrier was made here.
 *
 * @param storage - The carrier as the application uses it.
 */
const noteWrite = (storage: StoragePort): void => {
  counts.set(storage, ownWritesOf(storage) + 1);
};

/**
 * Wraps a carrier so its writes can be told apart from somebody else's.
 *
 * Applied around the whole stack (snapshots included) in the workspace
 * provider, so every path a save can take — a note, an entry, a settings field,
 * a snapshot, a delete — is counted once, at the one seam they share.
 *
 * @param storage - Carrier to wrap.
 * @returns The same carrier, counting the writes made through it.
 */
export const withOwnWrites = (storage: StoragePort): StoragePort => {
  const wrapped: StoragePort = {
    ...storage,
    writeText: async (path, text) => {
      await storage.writeText(path, text);
      noteWrite(wrapped);
    },
    writeBytes: async (path, blob) => {
      await storage.writeBytes(path, blob);
      noteWrite(wrapped);
    },
    remove: async (path) => {
      await storage.remove(path);
      noteWrite(wrapped);
    },
  };
  return wrapped;
};
