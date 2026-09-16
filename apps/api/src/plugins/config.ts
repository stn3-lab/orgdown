/**
 * A plugin's own configuration (`F-DP-003` US3.4, `ADR-0125` §5.2).
 *
 * `.orgdown/plugins/<id>/config.json`, beside the plugin and inside the
 * workspace. Three reasons for that carrier, and each of them is a rule this
 * repository already follows:
 *
 * * it **travels with the notes** — a plugin that wants an API key should not
 *   need the user to edit a file in a hidden application folder;
 * * it is **text a person can read and hand-edit**, which is the same promise
 *   the manifest makes (`ADR-0003`);
 * * the **host does not know what any key means**. A schema belongs to the
 *   plugin, and inventing one here would be inventing an interface on somebody
 *   else's behalf. What the host knows is the *shape* it can edit and hand over:
 *   one flat object of strings, numbers and booleans.
 *
 * A missing file is `{}` — a plugin with nothing configured is its normal state,
 * not an error. A file that is there but unreadable **is** an error, and the run
 * is refused rather than started with an empty object: a plugin told "nothing is
 * configured" when the user *did* configure something is a plugin behaving in a
 * way nobody asked for, and a typo in a settings file is exactly the kind of
 * thing that must be said out loud.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PLUGINS_DIRECTORY } from './registry.ts';

/** The file inside a plugin's folder. */
export const PLUGIN_CONFIG_FILE = 'config.json';

/** One value the key/value editor can hold. */
export type PluginConfigValue = string | number | boolean;

/** What a plugin is configured with. */
export type PluginConfig = Readonly<Record<string, PluginConfigValue>>;

/** Where one plugin's configuration lives, relative to the workspace. */
export const pluginConfigPath = (id: string): string =>
  `${PLUGINS_DIRECTORY}/${id}/${PLUGIN_CONFIG_FILE}`;

/**
 * Reads a configuration out of whatever a caller sent or a file holds.
 *
 * Only the shape is checked, and only the shape that can be edited and printed:
 * a flat object whose values are strings, numbers or booleans. A nested object
 * would be a structure the key/value editor cannot show, and `null` would be an
 * absent key spelled two ways — both are refused rather than flattened or
 * guessed (`ADR-0003` §4's discipline, applied to a second file).
 *
 * @param value - Parsed JSON, or a request body.
 * @returns The configuration, or `null` when it is not one.
 */
export const parsePluginConfig = (value: unknown): PluginConfig | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  const config: Record<string, PluginConfigValue> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key.trim() === '') {
      return null;
    }
    if (typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean') {
      config[key] = entry;
      continue;
    }
    return null;
  }
  return config;
};

/** What reading a plugin's configuration found. */
export type PluginConfigRead =
  | { readonly ok: true; readonly config: PluginConfig }
  | { readonly ok: false; readonly error: string };

/**
 * Reads one plugin's configuration.
 *
 * @param workspace - Workspace root, or `null`.
 * @param id - The plugin's id.
 * @returns The configuration, or why it could not be read.
 */
export const readPluginConfig = async (
  workspace: string | null,
  id: string,
): Promise<PluginConfigRead> => {
  if (workspace === null) {
    return { ok: true, config: {} };
  }

  let raw: string;
  try {
    raw = await readFile(join(workspace, pluginConfigPath(id)), 'utf8');
  } catch {
    // No file is a plugin nobody configured, which is the normal state.
    return { ok: true, config: {} };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: `${pluginConfigPath(id)} 不是合法的 JSON。` };
  }

  const config = parsePluginConfig(parsed);
  return config === null
    ? { ok: false, error: `${pluginConfigPath(id)} 只能是一层键值对（文本、数字或 true/false）。` }
    : { ok: true, config };
};

/**
 * Writes one plugin's configuration.
 *
 * Keys sorted, so changing one value is a one-line diff rather than a rewritten
 * file — the same reason the export layout and the canvas layout are written
 * that way.
 *
 * @param workspace - Workspace root.
 * @param id - The plugin's id.
 * @param config - The configuration to write.
 */
export const writePluginConfig = async (
  workspace: string,
  id: string,
  config: PluginConfig,
): Promise<void> => {
  const path = join(workspace, pluginConfigPath(id));
  await mkdir(dirname(path), { recursive: true });
  const sorted: Record<string, PluginConfigValue> = {};
  for (const key of Object.keys(config).sort()) {
    const value = config[key];
    if (value !== undefined) {
      sorted[key] = value;
    }
  }
  await writeFile(path, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
};
