/**
 * What a plugin asks for, and when (`F-DP-003`, `ADR-0134`).
 *
 * The rules are here rather than inside a component because three surfaces ask
 * them and must not disagree: the capture loop (who to wake), the command
 * palette (what to list), and the settings (what to say a plugin wants).
 */

import type { PluginInfo, PluginRunResult, PluginTrigger } from '@/shared/api/plugin-bridge';

/** Whether this plugin asked to be woken by that event. */
export const wakesOn = (plugin: PluginInfo, trigger: PluginTrigger): boolean =>
  plugin.enabled && plugin.triggers.includes(trigger);

/**
 * The plugins a capture wakes, in the order the bridge listed them.
 *
 * Two facts, and both have to hold: it asked for a capture *and* the user
 * enabled it. Being enabled is permission to be asked (`ADR-0065`) — a plugin
 * nobody turned on is a program this application does not start.
 *
 * @param plugins - What is installed.
 * @returns The plugins to tell about a new entry.
 */
export const captureWatchers = (plugins: readonly PluginInfo[]): readonly PluginInfo[] =>
  plugins.filter((plugin) => wakesOn(plugin, 'capture'));

/**
 * The row a plugin's command has in the palette.
 *
 * Namespaced by `plugin.` so a plugin can never take a command id from the
 * application — the registry is shared, and two things claiming `note.save`
 * would be a collision nobody would find by reading one file.
 *
 * @param plugin - The plugin.
 * @returns The command's id.
 */
export const pluginCommandId = (plugin: PluginInfo): string => `plugin.${plugin.id}`;

/**
 * What the palette lists.
 *
 * The word 插件 is in the title on purpose: the palette mixes what a plugin does
 * with what the application does, and a user deciding whether to run something
 * is entitled to know which of the two they are trusting.
 *
 * @param plugin - The plugin.
 * @returns The title.
 */
export const pluginCommandTitle = (plugin: PluginInfo): string => `插件：${plugin.name}`;

/** The search terms that find a plugin's command by what it is. */
export const pluginCommandKeywords = (plugin: PluginInfo): readonly string[] => [
  'plugin',
  '插件',
  plugin.id,
  plugin.name,
];

/** What a run asked for, in the words of somebody deciding. */
export interface RunWants {
  /** Files it asked to change. */
  readonly writes: readonly string[];
  /** How many entries it asked to append. */
  readonly captures: readonly string[];
  /** New files it asked for (`ADR-0140`). */
  readonly creates: readonly string[];
}

/**
 * Reads a run's proposals.
 *
 * A plugin does not write (`ADR-0036`): what comes back is what it *asked for*,
 * and the sentences here are the ones a person has to see before anything
 * happens. An empty answer is not a failure and is not hidden — it is a plugin
 * that had nothing to say.
 *
 * @param result - What a run produced.
 * @returns What it wants.
 */
export const runWants = (result: PluginRunResult): RunWants => ({
  writes: result.writes.map((write) => write.path),
  captures: result.captures,
  creates: result.creates.map((file) => file.path),
});
