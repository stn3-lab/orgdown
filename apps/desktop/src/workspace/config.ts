/**
 * The folder this installation works in (`ADR-0011`, `ADR-0039`).
 *
 * A packaged application cannot be told a path by an environment variable, and
 * the shell is the half that *can* ask: it owns a real dialog, it starts the
 * service that reads the workspace, and it is the only part of the product that
 * knows where it is installed. So the choice is remembered here — in the shell's
 * own user-data directory, not in the workspace, because it is the answer to
 * "which workspace" and therefore cannot live inside one — and both the service
 * and the window are pointed at it.
 *
 * The file is small and its failure modes are mundane: missing is "nothing
 * chosen yet", unreadable is the same, and a workspace that has since been
 * deleted is reported to the user when the window opens rather than crashing the
 * shell at startup.
 */

import { statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

/** Name of the shell's own configuration file, inside its user-data directory. */
export const SHELL_CONFIG_FILE = 'config.json';

/** What the shell remembers between runs. */
export interface ShellConfig {
  /** The folder the user chose, or `null` when they have not chosen one. */
  readonly workspace: string | null;
  /**
   * The folders this installation has worked in, most recent first.
   *
   * A person has more than one: notes and a work vault, or two projects. The
   * list is what a switcher offers (`F-OE-005` US3, `ADR-0252`), and it is kept
   * in the same file as the choice itself because they are the same fact seen
   * twice — "which one now" and "which ones before".
   */
  readonly workspaces: readonly string[];
}

/** What the shell knows about the chosen folder. */
export interface WorkspaceChoice {
  /** Absolute path. */
  readonly path: string;
  /** The folder's own name, for a window title or a tray tooltip. */
  readonly name: string;
}

/** Nothing chosen yet. */
export const NO_WORKSPACE: ShellConfig = { workspace: null, workspaces: [] };

/**
 * How many folders the list keeps.
 *
 * A menu of workspaces is a shortcut, not a manager (`F-OE-005` AC-OE-005.3
 * asks the interface for a list, not for fifty entries in one place): eight is
 * more than anybody switches between by hand, and the folder that falls off is
 * still one dialog away.
 */
export const MAX_REMEMBERED_WORKSPACES = 8;

/**
 * The list a new choice leaves behind: the current folder first, then what was
 * there before, without duplicates.
 *
 * @param remembered - What the file held.
 * @param current - The folder now in use, or `null`.
 * @returns The list to write, bounded.
 */
export const rememberedWorkspaces = (
  remembered: readonly string[],
  current: string | null,
): readonly string[] => {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const path of [current, ...remembered]) {
    const trimmed = typeof path === 'string' ? path.trim() : '';
    if (trimmed === '' || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    ordered.push(trimmed);
  }
  return ordered.slice(0, MAX_REMEMBERED_WORKSPACES);
};

/**
 * Reads the shell's configuration.
 *
 * @param userDataDirectory - The shell's own directory.
 * @returns The configuration, or "nothing chosen" when there is none.
 */
export const readShellConfig = async (userDataDirectory: string): Promise<ShellConfig> => {
  try {
    const text = await readFile(join(userDataDirectory, SHELL_CONFIG_FILE), 'utf8');
    const parsed = JSON.parse(text) as { readonly workspace?: unknown; readonly workspaces?: unknown };
    const workspace =
      typeof parsed.workspace === 'string' && parsed.workspace.trim() !== ''
        ? parsed.workspace
        : null;
    /*
     * A file written before this list existed has only the choice in it; the
     * choice is the first entry of a list of one, and nothing is guessed about
     * folders the installation never opened.
     */
    const stored = Array.isArray(parsed.workspaces)
      ? parsed.workspaces.filter((path): path is string => typeof path === 'string')
      : [];
    return {
      workspace,
      workspaces: rememberedWorkspaces(stored, workspace),
    };
  } catch {
    // Missing, unreadable or edited by hand: nothing is a workspace, and a
    // broken file must never be read as one.
    return NO_WORKSPACE;
  }
};

/**
 * Writes the shell's configuration.
 *
 * The list is normalised on the way out as well as on the way in: the current
 * folder is always the first entry, so a caller cannot write a file that says
 * one thing and lists another.
 *
 * @param userDataDirectory - The shell's own directory.
 * @param config - What to remember.
 */
export const writeShellConfig = async (
  userDataDirectory: string,
  config: ShellConfig,
): Promise<void> => {
  await mkdir(userDataDirectory, { recursive: true });
  await writeFile(
    join(userDataDirectory, SHELL_CONFIG_FILE),
    `${JSON.stringify(
      {
        version: 1,
        workspace: config.workspace,
        workspaces: rememberedWorkspaces(config.workspaces, config.workspace),
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
};

/**
 * Describes a folder, or answers `null` when it is not there.
 *
 * A workspace that was moved or deleted is a normal thing to find at startup —
 * people move folders — so it is reported as "nothing to open" rather than
 * thrown, and the window opens on its own empty state with the menu item that
 * fixes it.
 *
 * @param path - Candidate absolute path.
 * @returns The folder, or `null`.
 */
export const describeWorkspace = (path: string | null): WorkspaceChoice | null => {
  if (path === null || path.trim() === '') {
    return null;
  }
  try {
    // A directory, not merely something that exists: a file is not a workspace,
    // and listing it would answer with one document nobody can open.
    if (!statSync(path).isDirectory()) {
      return null;
    }
  } catch {
    return null;
  }
  return { path, name: basename(path) === '' ? path : basename(path) };
};
