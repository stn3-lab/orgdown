import { useEffect } from 'react';
import { useMemoizedFn } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useCommand } from '@/features/commands';
import { useOpenDocuments } from '@/features/open-documents';
import { usePluginOutcomeTarget } from '@/app/providers/use-workspace-repositories';
import { notePath } from '@orgdown/orgdown-core';
import type { PluginInfo } from '@/shared/api/plugin-bridge';
import {
  pluginCommandId,
  pluginCommandKeywords,
  pluginCommandTitle,
  wakesOn,
} from '../model/plugin-runs';
import type { PluginOutcomeTarget } from '../model/plugin-outcomes';
import { runPluginNow } from '../model/run-plugin';
import { appPluginStore, usePluginStore } from '../store/plugin-store';

/**
 * One plugin's row in the command palette (`ADR-0134`).
 *
 * A component per plugin because registering a command is a hook and a hook
 * cannot be called in a loop — which turns out to be the right shape anyway: the
 * command closes over the plugin it belongs to, and the plugin list changing
 * adds or removes exactly one row.
 *
 * @param props - The plugin, and the note in front.
 * @returns Nothing: it registers a command and draws no interface.
 */
const PluginCommandRow = ({
  plugin,
  activeSlug,
  outcomes,
}: {
  readonly plugin: PluginInfo;
  readonly activeSlug: string | null;
  /** The writers and the produced-files memory (`ADR-0036`, `ADR-0150`). */
  readonly outcomes: PluginOutcomeTarget;
}) => {
  const run = useMemoizedFn(async () => {
    /*
     * What the plugin is run over: the note in front, when it is the kind of
     * plugin that reads one. The plugin declared `workspace:read`, so it wants
     * text, and the text it means is whatever the user is looking at.
     *
     * The path is workspace-relative, and the host reads it from the workspace
     * folder — one folder for the application and the plugins in the desktop
     * shell, which is where this matters.
     */
    const path =
      plugin.permissions.includes('workspace:read') && activeSlug !== null
        ? notePath(activeSlug)
        : undefined;
    await runPluginNow(plugin, 'command', { path }, { store: appPluginStore, outcomes });
  });

  useCommand({
    id: pluginCommandId(plugin),
    title: pluginCommandTitle(plugin),
    keywords: pluginCommandKeywords(plugin),
    // A writer may want a plugin's answer about the sentence they are in.
    inEditor: true,
    run,
  });

  return null;
};

/**
 * The commands plugins contribute (`F-DP-003`, `ADR-0134`).
 *
 * One row per enabled plugin that asked for `command`, registered with the same
 * registry the application's own commands use — so a plugin's command is found
 * the same way, run the same way, and is as visible as anything built in, which
 * is the point of registering rather than inventing a second menu.
 *
 * @returns The rows, or nothing when no plugin offers one.
 */
const PluginCommands = () => {
  const { plugins } = usePluginStore();
  const documents = useOpenDocuments();
  const outcomes = usePluginOutcomeTarget();
  const { storage } = useWorkspace();

  /*
   * The list is read the first time the shell mounts, because the palette is
   * one keystroke away at any moment and a row that appears only after the
   * settings were opened is a row nobody finds.
   *
   * A different folder is a different set of plugins — the list belongs to the
   * workspace the *bridge* has — so the same effect asks again whenever the
   * carrier changes. It **reads** rather than forgets: the runs of this sitting
   * are still true, and clearing them here is a defect the probe found (the
   * carrier resolving a moment after mount reads as "another folder", and it
   * threw away a scheduled run that had just happened on the same page load).
   */
  useEffect(() => {
    void appPluginStore.refresh({ force: true });
  }, [storage]);

  return (
    <>
      {plugins
        .filter((plugin) => wakesOn(plugin, 'command'))
        .map((plugin) => (
          <PluginCommandRow
            key={plugin.id}
            plugin={plugin}
            /* `null` outside the provider: a plugin then runs with no file. */
            activeSlug={documents?.active ?? null}
            outcomes={outcomes}
          />
        ))}
    </>
  );
};

export default PluginCommands;
