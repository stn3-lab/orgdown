/**
 * When a scheduled plugin is due (`ADR-0136`).
 *
 * Two questions, and both of them are the bridge's rather than the caller's:
 * *has this cadence come round again?* and *when did it last have its turn?* The
 * answer lives in a file beside the plugin — `.orgdown/plugins/<id>/last-run`,
 * one ISO line — for the reasons `ADR-0135` gives about `config.json`: it
 * travels with the workspace, a person can read it, and deleting it loses
 * nothing the text says. The worst case of a lost marker is **one extra run**,
 * which is exactly `ADR-0002`'s test applied to operational state.
 *
 * Due-ness is counted in **local days**, because that is the unit the user lives
 * in and the unit the journal already uses (`ADR-0007`). "每天一次" that drifts
 * to 23:47 is not what anybody means.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { PluginSchedule } from './manifest.ts';
import { PLUGINS_DIRECTORY } from './registry.ts';

/** The file inside a plugin's folder that says when it last ran. */
export const PLUGIN_LAST_RUN_FILE = 'last-run';

/** Where one plugin's last run is written, relative to the workspace. */
export const pluginLastRunPath = (id: string): string =>
  `${PLUGINS_DIRECTORY}/${id}/${PLUGIN_LAST_RUN_FILE}`;

/**
 * The local day of a moment, as the journal writes one.
 *
 * Deliberately not `toISOString().slice(0, 10)`, which is the day in UTC: a
 * plugin's day is the user's day (`ADR-0007`), and an hour's difference is the
 * difference between "yesterday" and "today" for half the world.
 *
 * @param at - The moment.
 * @returns `YYYY-MM-DD`.
 */
export const localDayOf = (at: Date): string =>
  `${String(at.getFullYear())}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(
    at.getDate(),
  ).padStart(2, '0')}`;

/** How many local days lie between two moments, by their calendar days. */
const daysBetween = (from: Date, to: Date): number => {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((end - start) / 86_400_000);
};

/**
 * Whether a cadence has come round again.
 *
 * A plugin that has **never** run is due: the marker is written when it is
 * enabled (`ADR-0136` §4), so "no marker" means somebody deleted it, and one
 * extra run is a cheaper failure than a schedule that silently never fires.
 *
 * @param schedule - The declared cadence.
 * @param lastRun - When it last ran, or `null` when nothing says.
 * @param now - The moment to judge against.
 * @returns `true` when it should run now.
 */
export const isDue = (
  schedule: PluginSchedule,
  lastRun: string | null,
  now: Date,
): boolean => {
  if (lastRun === null) {
    return true;
  }
  const previous = new Date(lastRun);
  if (Number.isNaN(previous.getTime())) {
    return true;
  }
  return schedule === 'day'
    ? localDayOf(previous) !== localDayOf(now)
    : daysBetween(previous, now) >= 7;
};

/**
 * Reads when one plugin last ran.
 *
 * A marker that cannot be read is "never ran", which is the same answer as a
 * missing one and for the same reason: the failure it produces is one extra
 * run, not a schedule that stops.
 *
 * @param workspace - Workspace root, or `null`.
 * @param id - The plugin's id.
 * @returns The ISO timestamp, or `null`.
 */
export const readLastRun = async (workspace: string | null, id: string): Promise<string | null> => {
  if (workspace === null) {
    return null;
  }
  try {
    const raw = (await readFile(join(workspace, pluginLastRunPath(id)), 'utf8')).trim();
    return raw === '' ? null : raw;
  } catch {
    return null;
  }
};

/**
 * Writes when one plugin last ran.
 *
 * @param workspace - Workspace root.
 * @param id - The plugin's id.
 * @param at - The moment it ran.
 */
export const writeLastRun = async (workspace: string, id: string, at: Date): Promise<void> => {
  const path = join(workspace, pluginLastRunPath(id));
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${at.toISOString()}\n`, 'utf8');
};
