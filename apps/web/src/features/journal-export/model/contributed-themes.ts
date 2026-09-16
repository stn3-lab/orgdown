import { EXPORT_THEMES, parseContributedThemes, type ContributedTheme } from '@orgdown/orgdown-export';
import type { PluginInfo } from '@/shared/api/plugin-bridge';

/**
 * The export themes the workspace's plugins contribute (`ADR-0160`).
 *
 * The first declarative contribution in the plugin model, seen from the
 * application's side: each plugin's manifest carries data, the export package's
 * reader decides whether it is a theme, and this collects what survived.
 *
 * **Enabled plugins only.** Being on is permission to be asked (`ADR-0065`), and
 * a row in the settings and an entry in a list of themes is a way of being asked
 * — a plugin the user turned off, or one that cannot run on this version, is not
 * in their menus. It costs nothing to hold this line: a theme is data, and data
 * that is not wanted is not shown.
 *
 * A theme id is taken once, across plugins as well as within one: two plugins
 * that both call their theme `sepia` would otherwise be one radio button with
 * two meanings, and the first one to declare it keeps it, in the order the
 * bridge listed the plugins (which is by name, so it is stable).
 *
 * @param plugins - What is installed, as the bridge listed it.
 * @returns The themes, each with the plugin whose manifest declared it.
 */
export const contributedThemesOf = (
  plugins: readonly PluginInfo[],
): readonly (ContributedTheme & { readonly source: string })[] => {
  const taken = new Set<string>(EXPORT_THEMES);
  const themes: (ContributedTheme & { readonly source: string })[] = [];

  for (const plugin of plugins) {
    if (!plugin.enabled) {
      continue;
    }
    for (const theme of parseContributedThemes(plugin.themes, [...taken])) {
      taken.add(theme.id);
      /*
       * The plugin's name travels with the theme because the settings row shows
       * it: "旧纸" alone asks the user to remember where it came from, and a
       * theme is the one thing in this product a plugin can add without
       * permission — so saying who added it is the least it can do.
       */
      themes.push({ ...theme, source: plugin.name });
    }
  }
  return themes;
};
