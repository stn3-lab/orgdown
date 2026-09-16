/**
 * A carrier that keeps the last few versions of what it writes (`F-OE-012`).
 *
 * Applied **around the storage port** rather than inside the repositories,
 * because there is more than one write path and they must not each remember:
 * saving a note, editing an entry, applying an agent's rewrite, a tag rename,
 * an undo. The port is the one place every write goes through, so it is the one
 * place that can promise a version exists before the version is replaced.
 *
 * The rules are core's (`isSnapshotSubject`, `snapshotPath`, `snapshotsToPrune`)
 * and the policy of *when* is here: before a write, and before a delete, which
 * are the two ways a document stops existing as it was.
 */

import {
  isSnapshotSubject,
  snapshotDirectory,
  snapshotOfMark,
  snapshotPath,
  snapshotsToPrune,
  versionMarkOf,
} from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';

/**
 * Wraps a carrier so its documents have a past.
 *
 * Failure is swallowed on purpose: a snapshot that could not be written must
 * not stop the user's edit. History is a convenience, and an edit that fails
 * because the convenience failed is a worse outcome than an edit with one
 * version fewer.
 *
 * @param storage - Carrier to wrap.
 * @param now - Clock, injectable for tests.
 * @returns The same carrier, with documents versioned before they change.
 */
export const withSnapshots = (
  storage: StoragePort,
  now: () => number = Date.now,
): StoragePort => {
  /**
   * Keeps what a document was, before it becomes something else.
   * @param path - Workspace-relative path being changed.
   * @param before - Contents about to be replaced, or `null` when there were none.
   */
  const keepVersion = async (path: string, before: string | null): Promise<void> => {
    if (before === null || !isSnapshotSubject(path)) {
      return;
    }

    try {
      await storage.writeText(snapshotPath(path, now()), before);
      const kept = await storage.list(snapshotDirectory(path));
      /*
       * A version somebody named is theirs to keep (`F-OE-012` US-OE-012.1): it
       * is a decision, not a by-product of saving, so the count never deletes it.
       */
      const marks = new Set(kept.filter((candidate) => candidate.endsWith('.version')));
      const named = kept.filter((candidate) => marks.has(versionMarkOf(candidate)));
      for (const stale of snapshotsToPrune(kept, path, undefined, named)) {
        await storage.remove(stale);
      }
      /*
       * A name whose version is gone is a name for nothing — the case where
       * somebody removed the snapshot by hand, since a version they named is
       * never pruned (`F-OE-012` US-OE-012.1).
       */
      const snapshots = new Set(kept.filter((candidate) => candidate.endsWith('.org')));
      for (const mark of marks) {
        if (!snapshots.has(snapshotOfMark(mark))) {
          await storage.remove(mark).catch(() => undefined);
        }
      }
    } catch {
      // A history that cannot be written is not a reason to lose the edit.
    }
  };

  return {
    ...storage,
    writeText: async (path, text) => {
      const before = await storage.readText(path).catch(() => null);
      await keepVersion(path, before);
      await storage.writeText(path, text);
    },
    remove: async (path) => {
      const before = await storage.readText(path).catch(() => null);
      await keepVersion(path, before);
      await storage.remove(path);
    },
  };
};
