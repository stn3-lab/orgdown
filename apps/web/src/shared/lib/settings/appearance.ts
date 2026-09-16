/**
 * Light or dark, and who decides.
 *
 * The preference belongs to the workspace (it travels with the notes), but the
 * *resolved* value depends on the device, so a copy of the last choice is kept
 * in `localStorage`: the inline script in `index.html` reads it before the app
 * mounts, which is the only way to avoid a white flash for someone who chose
 * dark on a light machine.
 */

/** What the user asked for. */
export type AppearancePreference = 'system' | 'light' | 'dark';

/** What the screen actually is. */
export type Appearance = 'light' | 'dark';

/** Everything the theme needs to be applied. */
export const APPEARANCE_VALUES: readonly AppearancePreference[] = ['system', 'light', 'dark'];

/** Key of the device-side mirror read by the pre-paint script. */
export const APPEARANCE_CACHE_KEY = 'orgdown.appearance';

/**
 * Decides which appearance a preference means right now.
 *
 * @param preference - What the user asked for.
 * @param prefersDark - Whether the system currently asks for dark.
 * @returns The appearance to render.
 */
export const resolveAppearance = (
  preference: AppearancePreference,
  prefersDark: boolean,
): Appearance => (preference === 'system' ? (prefersDark ? 'dark' : 'light') : preference);

/**
 * Applies an appearance to a document.
 * @param root - The document element.
 * @param appearance - Appearance to apply.
 */
export const applyAppearance = (root: HTMLElement, appearance: Appearance): void => {
  root.classList.toggle('dark', appearance === 'dark');
};

/**
 * Whether a stored value is one we understand.
 * @param value - Raw value, e.g. from a settings file.
 * @returns `true` when it is a preference.
 */
export const isAppearancePreference = (value: unknown): value is AppearancePreference =>
  typeof value === 'string' && (APPEARANCE_VALUES as readonly string[]).includes(value);

/**
 * Mirrors the preference where the pre-paint script can find it.
 *
 * Failure is ignored on purpose: private-mode storage is a browser quirk, and a
 * flash of the wrong theme is a smaller problem than a broken workspace.
 *
 * @param preference - Preference to remember for the next page load.
 */
export const cacheAppearancePreference = (preference: AppearancePreference): void => {
  try {
    globalThis.localStorage?.setItem(APPEARANCE_CACHE_KEY, preference);
  } catch {
    // Nothing to do about it, and nothing depends on it.
  }
};
