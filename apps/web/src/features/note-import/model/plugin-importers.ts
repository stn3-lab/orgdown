/**
 * The formats plugins read (`ADR-0163`).
 *
 * `ADR-0125` §4 split the importers in two: the everyday formats are read here,
 * quickly and offline, and other people's formats belong to plugins. This is the
 * second half — what a plugin declares in its manifest becomes an offered reader
 * in the import dialog.
 *
 * Two rules decide the offer, and both are in this file so they are only written
 * once:
 *
 * * **only enabled, compatible plugins** (`ADR-0065`, `ADR-0143`) — a plugin the
 *   user turned off is not in their menus, and one this version cannot run is not
 *   asked anything;
 * * **a format the application reads itself is never offered**, whoever declares
 *   it: Markdown, HTML, OPML, `.enex`, `.docx`, a Notion `.zip` and plain text
 *   are the application's own, and enabling a plugin must not be able to take an
 *   offline reader away from the user.
 *
 * A file whose extension no plugin claims and no built-in reader knows keeps the
 * answer it always had: it is imported as the text it is.
 */

import { KEPT_REASONS, type KeptLine } from '@orgdown/orgdown-import';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import { createPluginBridge, type PluginBridge } from '@/shared/api/plugin-bridge';
import { clientEnv } from '@/shared/config/env';
import {
  BUILT_IN_IMPORT_EXTENSIONS,
  extensionOf,
  liftTitle,
  type ImportReaders,
  type ImportSource,
  type PluginReadOutcome,
} from './import-notes';

/** One reader a plugin offers, as the import dialog offers it. */
export interface OfferedImporter {
  /** The plugin that reads it, which is how the bridge is asked. */
  readonly pluginId: string;
  /** The plugin's own name, for saying who read the file. */
  readonly pluginName: string;
  /** Lowercase, with the dot: `.csv`. */
  readonly extension: string;
  /** What the plugin calls the format, in its own words. */
  readonly name: string;
}

/**
 * The formats plugins are offering right now.
 *
 * @param plugins - The plugins the workspace has, as the bridge listed them.
 * @returns One entry per offered format, in the order the plugins came in; a
 *   format declared twice is offered once, by the first plugin that declared it.
 */
export const offeredImporters = (plugins: readonly PluginInfo[]): readonly OfferedImporter[] => {
  const builtIn = new Set(BUILT_IN_IMPORT_EXTENSIONS);
  const taken = new Set<string>();
  const offered: OfferedImporter[] = [];

  for (const plugin of plugins) {
    if (!plugin.enabled || !plugin.compatible) {
      continue;
    }
    for (const read of plugin.imports ?? []) {
      // The manifest's extension is bare (`csv`); everything after this point
      // speaks in the dotted spelling the picker and the file names use.
      const extension = `.${read.extension}`;
      if (builtIn.has(extension) || taken.has(extension)) {
        continue;
      }
      taken.add(extension);
      offered.push({
        pluginId: plugin.id,
        pluginName: plugin.name,
        extension,
        name: read.name,
      });
    }
  }
  return offered;
};

/**
 * Builds the readers an import hands to the planner.
 *
 * The bridge is built here when nobody passes one, which is what the page does;
 * a test passes its own, because what a plugin answers is not this file's
 * question. A plugin that fails is **not** silently turned into plain text: the
 * outcome carries the plugin's own sentence, and the plan shows it
 * (`ADR-0163` §5) — importing a document as rubble without saying so is the one
 * thing a converter must not do.
 *
 * @param plugins - The plugins the workspace has.
 * @param bridge - The plugin client, or the application's own.
 * @returns The readers, ready for `planImport`.
 */
export const createPluginReaders = (
  plugins: readonly PluginInfo[],
  bridge: PluginBridge = createPluginBridge(clientEnv.apiBaseUrl),
): ImportReaders => {
  const offered = offeredImporters(plugins);

  return {
    extensions: offered.map((importer) => importer.extension),
    read: async (source: ImportSource): Promise<PluginReadOutcome> => {
      const extension = extensionOf(source.name);
      const importer = offered.find((one) => one.extension === extension);
      if (importer === undefined || source.bytes === undefined) {
        return { kind: 'none' };
      }

      const reply = await bridge.importFile(importer.pluginId, source.name, source.bytes);
      if ('error' in reply) {
        return { kind: 'failed', message: reply.error };
      }
      /*
       * `kept` arrives from a plugin, through the bridge's own validation
       * (`apps/api`'s `checkKept`), and the planner reads the same shape the
       * built-in readers produce — so a plugin's report is counted by the same
       * sentence (`describeKept`).
       *
       * The document's own `#+TITLE:` is lifted out, because the plugin answered
       * with a **document**: leaving it in the body would write a second title
       * line, and the note would be named after the file instead of after the
       * name the plugin knew.
       */
      const document = liftTitle(reply.value.text);
      return {
        kind: 'document',
        note: {
          title: document.title,
          body: document.body,
          /*
           * A reason this application cannot name is dropped rather than counted:
           * the bridge refuses one, so this only happens when something that is
           * not this bridge answered, and counting a loss under a word nobody
           * defined would be inventing the word.
           *
           * `line: 0` because a plugin reports what it could not read, not where
           * in a file this application never saw: the plan's sentence counts
           * reasons, and that is the honest half of what a report can say.
           */
          kept: (reply.value.kept ?? []).flatMap((line): readonly KeptLine[] => {
            const reason = KEPT_REASONS.find((one) => one === line.reason);
            return reason === undefined ? [] : [{ line: 0, reason, text: line.text }];
          }),
          assets: [],
        },
      };
    },
  };
};
