import type { StoragePort } from '@/shared/lib/storage';
import type { WorkspaceDataset } from './dataset';

/**
 * Marker that says this carrier has been seeded.
 *
 * Inside the workspace, because the carrier it describes is the workspace: a
 * browser database has no other place to keep a note like this, and the file is
 * harmless — `.orgdown/` is already where configuration lives (ADR-0002).
 */
export const SEED_MARKER = '.orgdown/seed.json';

export interface SeedOptions {
  /** Wipes the carrier first, throwing away whatever was done in the session. */
  readonly force?: boolean;
}

/**
 * Writes a dataset into a carrier, once.
 *
 * The marker is what makes "once" true: a development session is *meant* to be
 * editable, so a second visit must not undo the poking that happened in the
 * first. `force` is the explicit "put it back" — the banner's reset button, and
 * the only path that discards anything.
 *
 * @param storage - Carrier to write into.
 * @param dataset - Files to write.
 * @param options - Whether to overwrite what is already there.
 * @returns `true` when the dataset was written.
 */
export const seedWorkspace = async (
  storage: StoragePort,
  dataset: WorkspaceDataset,
  options: SeedOptions = {},
): Promise<boolean> => {
  const force = options.force === true;
  const marker = await storage.readText(SEED_MARKER).catch(() => null);
  if (marker !== null && !force) {
    return false;
  }

  if (force) {
    // Listed first, then removed: deleting while iterating a listing would make
    // the outcome depend on the carrier's iteration order.
    for (const path of await storage.list()) {
      await storage.remove(path);
    }
  }

  for (const file of dataset.files) {
    await storage.writeText(file.path, file.text);
  }
  await storage.writeText(SEED_MARKER, `${JSON.stringify({ name: dataset.name }, null, 2)}\n`);
  return true;
};
