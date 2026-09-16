/**
 * What every window of the shell is given (`ADR-0149` §6).
 *
 * **One object rather than two lists of preferences.** The application window
 * was once created without the preload script while the capture window had it,
 * and the two lists drifted exactly that far: the packaged application's window
 * came up on an **empty workspace**, because the page never found the bridge and
 * fell back to a carrier of its own. Nobody noticed in development, where the
 * demo seed fills that carrier — the defect existed only in the build a user
 * would install.
 *
 * Keeping it here, as a function of the resolved paths, is what makes the rule
 * testable without starting Electron: `window-preferences.test.ts` asserts the
 * preload is passed and the isolation settings are what they were.
 */

/** How a window of the shell is allowed to see the machine. */
export interface WindowPreferences {
  /** The bridge the renderer talks to the shell through. */
  readonly preload: string;
  readonly contextIsolation: true;
  readonly nodeIntegration: false;
  readonly sandbox: true;
}

/**
 * Builds the preferences for one window.
 *
 * @param preload - Absolute path of the preload script (`AppPaths.preload`).
 * @returns The `webPreferences` every window is created with.
 */
export const windowPreferences = (preload: string): WindowPreferences => ({
  preload,
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
});
