/**
 * What the application does with what a plugin asked for (`ADR-0036`, `ADR-0150`).
 *
 * One rule, one place, because there are two paths into it — a run the user asked
 * for (`run-plugin.ts`) and an event that woke a plugin (`apply-outcomes.ts`) —
 * and a plugin's proposals must be treated the same whichever way it was woken.
 *
 * * **`captures`** are entries, which `ADR-0026` lets the application write
 *   directly, through the ordinary journal writer;
 * * **`creates`** are new files, written directly too, and refused where a file
 *   already is (`ADR-0140`);
 * * **`writes`** are changes to what somebody already wrote — unless the path is
 *   one **this plugin produced**, in which case the file is the plugin's own
 *   output and the application refreshes it (`ADR-0150`). Everything else stays
 *   a proposal: `它请求修改：…（没有替你改）`.
 *
 * A write that fails is counted by not being counted, and the rest go on: the
 * number is what actually happened, which is the difference between a report and
 * a promise.
 */

import type { PluginRunResult } from '@/shared/api/plugin-bridge';

/** What writing a plugin's proposals needs, all of it storage-bound. */
export interface PluginOutcomeTarget {
  /**
   * Appends one entry, through the ordinary journal writer.
   *
   * The plugin's id travels with it, because the entry remembers who proposed it
   * (`ADR-0161`): a line somebody else's program suggested is still the user's
   * text, and the file says whose idea it was.
   */
  readonly write: (text: string, proposedBy: string) => Promise<void>;
  /** Creates one file, refusing a path that is already there (`ADR-0140`). */
  readonly create: (path: string, text: string) => Promise<void>;
  /** Replaces one file that this plugin produced (`ADR-0150`). */
  readonly update: (path: string, text: string) => Promise<void>;
  /** The paths a plugin has produced, as the workspace remembers them. */
  readonly readProduced: (id: string) => Promise<readonly string[]>;
  /** Remembers paths the application has just written on a plugin's behalf. */
  readonly rememberProduced: (id: string, paths: readonly string[]) => Promise<void>;
}

/** What applying one plugin's answer produced. */
export interface AppliedOutcomes {
  /** Entries that landed. */
  readonly written: number;
  /** The files this run created, by path. */
  readonly created: readonly string[];
  /** The plugin's own files this run refreshed, by path. */
  readonly updated: readonly string[];
}

/**
 * Applies one plugin's answer, and says what happened.
 *
 * @param id - Plugin id, which is what ownership is remembered by.
 * @param result - What the plugin asked for.
 * @param target - The writers, and the produced-files memory.
 * @returns What actually landed, was created, and was refreshed.
 */
export const applyPluginResult = async (
  id: string,
  result: PluginRunResult,
  target: PluginOutcomeTarget,
): Promise<AppliedOutcomes> => {
  let written = 0;
  for (const text of result.captures) {
    try {
      await target.write(text, id);
      written += 1;
    } catch {
      // Counted by not being counted: the number is what happened.
    }
  }

  const createdPaths: string[] = [];
  for (const file of result.creates) {
    try {
      await target.create(file.path, file.text);
      createdPaths.push(file.path);
    } catch {
      // A path that is already there is the common case, and the refusal is the
      // rule (`ADR-0140`): reported by the paths that are missing from this list,
      // not by an exception.
    }
  }
  if (createdPaths.length > 0) {
    await target.rememberProduced(id, createdPaths);
  }

  const owned = new Set(await target.readProduced(id));
  const updated: string[] = [];
  for (const file of result.writes) {
    /*
     * A file this run just created is not also refreshed: the create wrote it,
     * and a second write of the same bytes would be an edit that says nothing
     * (`ADR-0150`). That is what makes "one path, asked for as both a create and
     * a write" behave the way a plugin that keeps a file up to date wants —
     * created the first time, refreshed afterwards.
     */
    if (createdPaths.includes(file.path) || !owned.has(file.path)) {
      continue;
    }
    try {
      await target.update(file.path, file.content);
      updated.push(file.path);
    } catch {
      // A file the plugin produced and somebody deleted is not ours to recreate:
      // the run reports the write it could not make, like any other.
    }
  }

  return { written, created: createdPaths, updated };
};
