/**
 * Whether the network may reach this workspace's read-only pages (`ADR-0050`).
 *
 * One switch rather than one per feature. "May the machine beside me read what
 * this workspace publishes" is a single fact about the workspace; two switches
 * would be two answers, and the one that mattered would be the one nobody
 * remembered turning on. The calendar grew this question first (`.orgdown/
 * calendar.json`), and its answer is still read when this file has none, so a
 * workspace that had already decided does not have to decide again.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Where the switch lives, relative to the workspace. */
export const NETWORK_FILE = '.orgdown/network.json';

/** What the file holds. */
interface NetworkFile {
  readonly version: 1;
  /** Whether read-only published pages may be reached over the network. */
  readonly lan: boolean;
}

/**
 * Reads the switch.
 *
 * A missing file answers `null` — "never asked" — which is not the same as "no",
 * because a workspace that answered this question before this file existed still
 * has its answer somewhere else.
 *
 * @param workspace - Workspace root, or `null`.
 * @returns The stored answer, or `null` when nobody has ever said.
 */
export const readNetworkLan = async (workspace: string | null): Promise<boolean | null> => {
  if (workspace === null) {
    return null;
  }
  try {
    const parsed = JSON.parse(await readFile(join(workspace, NETWORK_FILE), 'utf8')) as {
      readonly lan?: unknown;
    };
    return typeof parsed.lan === 'boolean' ? parsed.lan : null;
  } catch {
    // A broken settings file is "never asked", never "yes".
    return null;
  }
};

/**
 * Writes the switch.
 *
 * @param workspace - Workspace root.
 * @param lan - Whether the network may reach published pages.
 */
export const writeNetworkLan = async (workspace: string, lan: boolean): Promise<void> => {
  const path = join(workspace, NETWORK_FILE);
  await mkdir(dirname(path), { recursive: true });
  const contents: NetworkFile = { version: 1, lan };
  await writeFile(path, `${JSON.stringify(contents, null, 2)}\n`, 'utf8');
};

/**
 * The switch in force: the environment's answer, then this file's, then whatever
 * the feature that asked first had recorded.
 *
 * The environment wins because it is the deliberate override — a service started
 * by hand, a script — and a published page that ignored it would be answering an
 * address its operator did not open.
 *
 * @param workspace - Workspace root, or `null`.
 * @param fromEnvironment - `ORGDOWN_CALENDAR_LAN`, or `null`.
 * @param legacy - Where the first feature kept its answer.
 * @returns `true` when the network may reach published pages.
 */
export const resolveNetworkLan = async (
  workspace: string | null,
  fromEnvironment: boolean | null,
  legacy: () => Promise<boolean>,
): Promise<boolean> => {
  if (fromEnvironment !== null) {
    return fromEnvironment;
  }
  const stored = await readNetworkLan(workspace);
  return stored ?? (await legacy());
};
