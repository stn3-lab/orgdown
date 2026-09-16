/**
 * The plugins this workspace has, and which of them the user turned on
 * (`ADR-0003`).
 *
 * Installation is a folder: `.orgdown/plugins/<id>/plugin.json`, placed by the
 * user or by a future marketplace. What is *enabled* is a list beside the
 * workspace, because it is a decision about these notes and the user's trust,
 * and it should travel with them — the same reasoning as every other workspace
 * setting.
 */

import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pluginConfigPath, readPluginConfig, type PluginConfig } from './config.ts';
import { engineMismatch } from './engines.ts';
import { parsePluginManifest, readPluginManifest, type PluginManifest } from './manifest.ts';
import { pluginLastRunPath, readLastRun } from './schedule.ts';
import { hostVersionOf } from '../version.ts';

/** Where installed plugins live, relative to the workspace. */
export const PLUGINS_DIRECTORY = '.orgdown/plugins';

/** Where the enabled list lives, relative to the workspace. */
export const PLUGINS_FILE = '.orgdown/plugins.json';

/** One plugin, as the workspace has it. */
export interface InstalledPlugin extends PluginManifest {
  /**
   * Whether the user turned it on.
   *
   * Being enabled is permission to be asked, not permission to run: nothing
   * starts until a caller asks for a specific plugin by name.
   */
  readonly enabled: boolean;
  /**
   * What the user answered this plugin with (`ADR-0125` §5.2), or `{}`.
   *
   * Handed to the plugin as `input.config` on every run — a plugin's own
   * settings are not workspace text, so they are not gated by a permission:
   * the user typed them *for this plugin*.
   */
  readonly config: PluginConfig;
  /** Where those answers live, workspace-relative, for a row to show. */
  readonly configFile: string;
  /**
   * Why the configuration could not be read, when it could not.
   *
   * A file that is there and unreadable is not "nothing configured": a run is
   * refused rather than started with an empty object (`config.ts`).
   */
  readonly configError?: string;
  /**
   * When a scheduled plugin last had its turn (`ADR-0136`), or `null`.
   *
   * The settings row says it, because "每天自动跑" without a date is a promise
   * nobody can check.
   */
  readonly lastRun: string | null;
  /** Where that timestamp lives, workspace-relative. */
  readonly lastRunFile: string;
  /**
   * Whether it was written for this version of OrgDown (`ADR-0143`).
   *
   * `false` means the plugin is installed and readable and the application
   * refuses to run it: the version it was written against and the version that
   * would run it do not meet. It stays listed, with
   * {@link InstalledPlugin.incompatibleReason}, because the user's job is to see
   * why the thing they installed is not doing anything.
   */
  readonly compatible: boolean;
  /** Why it is not loaded, when it is not (`ADR-0143`). */
  readonly incompatibleReason?: string;
}

/**
 * Reads the ids the user enabled.
 *
 * A missing or broken file means nothing is enabled — a settings file somebody
 * edited must never be read as "yes".
 *
 * @param workspace - Workspace root, or `null`.
 * @returns The ids.
 */
export const readEnabledPlugins = async (workspace: string | null): Promise<readonly string[]> => {
  if (workspace === null) {
    return [];
  }
  try {
    const parsed = JSON.parse(await readFile(join(workspace, PLUGINS_FILE), 'utf8')) as {
      readonly enabled?: unknown;
    };
    return Array.isArray(parsed.enabled)
      ? parsed.enabled.filter((id): id is string => typeof id === 'string' && id.trim() !== '')
      : [];
  } catch {
    return [];
  }
};

/**
 * Writes the enabled list.
 *
 * @param workspace - Workspace root.
 * @param ids - The plugins the user turned on.
 */
export const writeEnabledPlugins = async (
  workspace: string,
  ids: readonly string[],
): Promise<void> => {
  const path = join(workspace, PLUGINS_FILE);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify({ version: 1, enabled: ids }, null, 2)}\n`, 'utf8');
};

/**
 * Lists what is installed.
 *
 * A folder without a readable manifest is skipped rather than listed as a
 * broken plugin: the user needs to see what works and what it asks for, and a
 * half-read entry teaches them nothing they can act on.
 *
 * @param workspace - Workspace root, or `null`.
 * @param version - The OrgDown version to judge `engines` against, defaulting to
 *   the host's own (`ADR-0143`).
 * @returns The plugins, by name.
 */
export const listPlugins = async (
  workspace: string | null,
  version: string = hostVersionOf(),
): Promise<readonly InstalledPlugin[]> => {
  if (workspace === null) {
    return [];
  }

  let entries: readonly string[];
  try {
    entries = await readdir(join(workspace, PLUGINS_DIRECTORY));
  } catch {
    return [];
  }

  const enabled = new Set(await readEnabledPlugins(workspace));
  const found: InstalledPlugin[] = [];
  for (const entry of entries) {
    let raw: string;
    try {
      raw = await readFile(join(workspace, PLUGINS_DIRECTORY, entry, 'plugin.json'), 'utf8');
    } catch {
      continue;
    }
    const manifest = parsePluginManifest(raw);
    if (manifest === null) {
      continue;
    }
    const config = await readPluginConfig(workspace, manifest.id);
    const lastRun = manifest.triggers.includes('schedule')
      ? await readLastRun(workspace, manifest.id)
      : null;
    /*
     * An incompatible plugin is reported as **not enabled**, whatever the
     * enabled list says. Being enabled is permission to be *asked* (`ADR-0065`),
     * and no version of this application would ask it — but the user's decision
     * stays in the file, so an upgrade that makes the plugin compatible again
     * brings it back without anybody clicking twice (`ADR-0125` §5.3).
     */
    const incompatible = engineMismatch(manifest.engines, version);
    found.push({
      ...manifest,
      enabled: incompatible === null && enabled.has(manifest.id),
      config: config.ok ? config.config : {},
      configFile: pluginConfigPath(manifest.id),
      lastRun,
      lastRunFile: pluginLastRunPath(manifest.id),
      compatible: incompatible === null,
      ...(config.ok ? {} : { configError: config.error }),
      ...(incompatible === null ? {} : { incompatibleReason: incompatible }),
    });
  }

  return found.sort((left, right) => left.name.localeCompare(right.name));
};

/** A folder in `.orgdown/plugins/` that this host cannot read (`ADR-0193`). */
export interface UnreadablePlugin {
  /** The folder's name, which is what the user can go and look at. */
  readonly folder: string;
  /** Why it is not a plugin, in the host's own words. */
  readonly error: string;
}

/**
 * The plugin folders this host cannot read, and why.
 *
 * {@link listPlugins} skips them — a half-understood manifest is not a plugin
 * anyone should be able to enable — and skipping silently is the thing this
 * list exists to fix: somebody copied a folder in, opened the settings, and saw
 * nothing at all. `ADR-0125`'s rule is that the user is told what a plugin asks
 * for *before* it runs; the other half of that is being told that something they
 * installed is not going to run and why.
 *
 * @param workspace - Workspace root, or `null`.
 * @returns One entry per folder, in folder order.
 */
export const listUnreadablePlugins = async (
  workspace: string | null,
): Promise<readonly UnreadablePlugin[]> => {
  if (workspace === null) {
    return [];
  }

  let entries: readonly string[];
  try {
    entries = (await readdir(join(workspace, PLUGINS_DIRECTORY))).sort();
  } catch {
    return [];
  }

  const found: UnreadablePlugin[] = [];
  for (const entry of entries) {
    let raw: string;
    try {
      raw = await readFile(join(workspace, PLUGINS_DIRECTORY, entry, 'plugin.json'), 'utf8');
    } catch {
      found.push({ folder: entry, error: '这个文件夹里没有 plugin.json。' });
      continue;
    }
    const read = readPluginManifest(raw);
    if ('error' in read) {
      found.push({ folder: entry, error: read.error });
    }
  }

  return found;
};

/**
 * Finds one installed plugin.
 *
 * @param workspace - Workspace root, or `null`.
 * @param id - The plugin's id.
 * @param version - The OrgDown version to judge `engines` against (`ADR-0143`).
 * @returns The plugin, or `null`.
 */
export const findPlugin = async (
  workspace: string | null,
  id: string,
  version: string = hostVersionOf(),
): Promise<InstalledPlugin | null> =>
  (await listPlugins(workspace, version)).find((plugin) => plugin.id === id) ?? null;
