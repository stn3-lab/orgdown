/**
 * The folder the application was opened with (`ADR-0149`).
 *
 * A desktop application is opened with a document: dragging a folder onto its
 * icon, "Open With", `open -a OrgDown ~/Notes`, or a shortcut that carries a path
 * on the command line. The shell ignored all of those and came up with whatever
 * it remembered — which reads as "the app did not open that".
 *
 * The shape of `argv` differs by how the application was started, and that is the
 * whole reason this is a function rather than a line in `main.ts`:
 *
 * * a packaged application is `OrgDown.app` — `argv[0]` is the executable and
 *   everything after it is the user's;
 * * a checkout runs `electron .`, so the first *non-switch* argument is the app
 *   path and the user's arguments follow it;
 * * Electron and Chromium add switches of their own (`--inspect=0`,
 *   `--remote-debugging-port=0`, `-psn_0_123456`) — **before** the app path when
 *   a tool starts it, which is why they are dropped first rather than counted.
 *
 * What counts as a folder is not decided here: `describeWorkspace` owns that
 * rule (a path that is really a directory), so a file or a typo is not adopted.
 */

import { describeWorkspace } from './config.js';

/** How the application was started, as far as this rule needs to know. */
export interface LaunchArguments {
  /** The process's own arguments. */
  readonly argv: readonly string[];
  /** Whether this is a shipped application (see the module's note on `argv`). */
  readonly isPackaged: boolean;
}

/**
 * The first argument that names a folder, or `null`.
 *
 * The *first* rather than the last: a launcher that passes anything at all passes
 * the thing the user opened, and a later argument that happens to be a path is
 * more likely to be a switch's value than a second folder to open.
 *
 * @param launch - The arguments, and whether the app is packaged.
 * @returns The folder's path, or `null` when the launch carried none.
 */
export const openedFolderOf = (launch: LaunchArguments): string | null => {
  /*
   * Switches first, then the app path: a real launch from a tool looks like
   * `[electron, --inspect=0, --remote-debugging-port=0, out/main.js, folder]`,
   * and counting positions would have read `out/main.js` — or, with `electron .`
   * and a switch, the current directory — as the folder to open.
   */
  const positioned = launch.argv.slice(1).filter((argument) => !argument.startsWith('-'));
  const candidates = launch.isPackaged ? positioned : positioned.slice(1);

  for (const candidate of candidates) {
    const choice = describeWorkspace(candidate);
    if (choice !== null) {
      return choice.path;
    }
  }

  return null;
};
