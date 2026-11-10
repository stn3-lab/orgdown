/**
 * Keeps the native window appearance in step with the workspace preference.
 *
 * macOS derives the inactive traffic-light colours from the window's effective
 * appearance. A transparent, vibrant window whose renderer is dark while
 * AppKit is still in light mode therefore loses contrast exactly when it loses
 * focus. The renderer owns the preference; this module owns the validation and
 * the native-theme handoff.
 */

/** What the user asked for. */
export type AppearancePreference = 'system' | 'light' | 'dark';

/** The part of Electron's `nativeTheme` this module needs. */
export interface NativeThemeTarget {
  themeSource: AppearancePreference;
}

/**
 * Applies a renderer-selected appearance to the native theme.
 *
 * @param theme - The native theme object.
 * @param preference - Untrusted renderer input.
 * @returns `true` when the preference was valid and applied.
 */
export const applyNativeAppearance = (
  theme: NativeThemeTarget,
  preference: unknown,
): preference is AppearancePreference => {
  if (preference !== 'system' && preference !== 'light' && preference !== 'dark') {
    return false;
  }

  theme.themeSource = preference;
  return true;
};
