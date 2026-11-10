/**
 * Sends the workspace's appearance preference to the desktop shell.
 *
 * The renderer paints its own theme, but macOS paints the traffic lights from
 * the window's native appearance. Both halves must agree or the inactive
 * controls can disappear against a transparent window.
 */

import {
  isAppearancePreference,
  type AppearancePreference,
} from '@/shared/lib/settings/appearance';

/** The optional shell verb used for the native-theme handoff. */
interface NativeAppearanceShell {
  setAppearance(preference: AppearancePreference): void;
}

/**
 * Reads `orgdownShell.setAppearance` without requiring the rest of the bridge.
 *
 * The browser and older preloads do not have this method. Appearance still
 * works entirely in CSS there; only the native handoff is skipped.
 *
 * @param scope - Object to inspect; the global object by default.
 * @returns The bridge, or `null` when this page has no native shell verb.
 */
const nativeAppearanceShell = (scope: unknown = globalThis): NativeAppearanceShell | null => {
  const candidate = (scope as { readonly orgdownShell?: unknown } | null)?.orgdownShell;
  if (typeof candidate !== 'object' || candidate === null) {
    return null;
  }

  const setAppearance = (candidate as Record<string, unknown>).setAppearance;
  if (typeof setAppearance !== 'function') {
    return null;
  }

  return {
    setAppearance: (preference) => {
      setAppearance.call(candidate, preference);
    },
  };
};

/**
 * Mirrors the appearance preference into the native window.
 *
 * `system` is sent as `system`, never as its current resolved value: the shell
 * must keep following later operating-system changes.
 *
 * @param preference - The workspace's requested appearance.
 * @param scope - Object to inspect; the global object by default.
 */
export const syncNativeAppearance = (
  preference: AppearancePreference,
  scope: unknown = globalThis,
): void => {
  if (!isAppearancePreference(preference)) {
    return;
  }
  nativeAppearanceShell(scope)?.setAppearance(preference);
};
