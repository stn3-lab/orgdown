import {
  formatVersionMark,
  snapshotPath,
  versionMarkOf,
  type VersionMark,
} from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';

/**
 * Naming the version a document is in right now (`F-OE-012` US-OE-012.1).
 *
 * Automatic versions are taken **before** a change, which is what makes "go
 * back" possible; a milestone is the opposite gesture — the author decides *this*
 * is worth keeping, so the version is taken of what is on disk **now**, under a
 * name they chose.
 *
 * It writes through the same carrier as everything else, into the same history
 * directory (`ADR-0022`): a named version is a snapshot with a sidecar, not a
 * second kind of thing to look after. The snapshot directory is not itself a
 * snapshot subject, so naming a version cannot recursively version the version.
 *
 * @param storage - The workspace carrier, decorated with snapshots.
 * @param path - Workspace-relative path of the document.
 * @param mark - The name and the optional description.
 * @param now - Clock, injectable for tests.
 * @returns `true` when the version was written.
 */
export const saveNamedVersion = async (
  storage: StoragePort,
  path: string,
  mark: VersionMark,
  now: () => number = Date.now,
): Promise<boolean> => {
  const name = mark.name.trim();
  if (name === '') {
    return false;
  }

  try {
    const text = await storage.readText(path);
    if (text === null) {
      // A note that is not there has no version to name.
      return false;
    }
    const snapshot = snapshotPath(path, now());
    await storage.writeText(snapshot, text);
    await storage.writeText(
      versionMarkOf(snapshot),
      formatVersionMark({ name, description: mark.description }),
    );
    return true;
  } catch {
    // Failing to keep a version must not take the document with it — the same
    // rule the automatic snapshots live by (`ADR-0022`).
    return false;
  }
};
