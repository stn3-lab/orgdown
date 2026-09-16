/**
 * Which files each plugin produced (`ADR-0150`).
 *
 * A plugin may **create** files (`ADR-0140`), and until now that was the end of
 * it: a second run that asked for the same path was refused, so anything a
 * plugin keeps up to date had to name a new file every time — the example
 * plugin's dated `字数-<date>.md` is exactly that workaround. That is the wall a
 * connector runs into first: a calendar or a page mirrored into the workspace
 * *has* to be written again.
 *
 * What makes a rewrite honest is **ownership**: the application remembers which
 * paths a plugin created, and refreshes only those. A `write` to anything else
 * stays a proposal a person decides on (`ADR-0036`), and the memory itself is
 * the application's, beside the workspace, in the plugin's own folder — deleting
 * it loses no knowledge, only the ability to refresh (`ADR-0002`'s test: the
 * files are the truth, this is a note about who made them).
 */

import type { StoragePort } from '@/shared/lib/storage';

/** Where one plugin's list of produced paths lives, workspace-relative. */
export const producedFilesPath = (id: string): string => `.orgdown/plugins/${id}/produced.json`;

/**
 * The files a plugin has produced, as the workspace remembers them.
 *
 * A file that is missing, unreadable or not a list of strings reads as "nothing
 * known" rather than as an error: the consequence is a plugin that cannot
 * refresh what it made, which is the state every plugin was in before this
 * existed — not a reason to refuse to run it.
 *
 * @param storage - Workspace carrier.
 * @param id - Plugin id.
 * @returns The paths, in the order they were first produced.
 */
export const readProducedFiles = async (
  storage: StoragePort,
  id: string,
): Promise<readonly string[]> => {
  try {
    const text = await storage.readText(producedFilesPath(id));
    if (text === null) {
      return [];
    }
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((path): path is string => typeof path === 'string' && path.trim() !== '');
  } catch {
    return [];
  }
};

/**
 * Adds paths to what a plugin has produced.
 *
 * A union rather than a replacement: a plugin that produces a file this time and
 * another one next time owns both, and nothing here ever *forgets* a file —
 * deleting it by hand is the user's act, and the next run of that plugin will
 * simply be refused again if it asks for the same path (`ADR-0140`).
 *
 * @param storage - Workspace carrier.
 * @param id - Plugin id.
 * @param paths - Paths the application just wrote on its behalf.
 */
export const rememberProducedFiles = async (
  storage: StoragePort,
  id: string,
  paths: readonly string[],
): Promise<void> => {
  const known = await readProducedFiles(storage, id);
  const next = [...known];
  for (const path of paths) {
    if (!next.includes(path)) {
      next.push(path);
    }
  }
  if (next.length === known.length) {
    return;
  }
  await storage.writeText(producedFilesPath(id), `${JSON.stringify(next, null, 2)}\n`);
};
