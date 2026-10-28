/**
 * The interface's visual language, independent of light and dark.
 *
 * The registry names themes and owns the document attribute that selects one.
 * It deliberately contains no colour values: those live in the design token
 * stylesheet, where a theme can describe both appearances without duplicating
 * component rules.
 */

/**
 * Every interface theme this build can render.
 *
 * Mist is the product's language (`ADR-0266`): one neutral stage, one white
 * work card, a bare rail and a single indigo accent. The registry keeps the
 * `data-ui-theme` contract from `ADR-0260` so a second language is added here
 * plus a token block, never by rewriting pages.
 */
export const INTERFACE_THEMES = [
  {
    id: 'mist',
    name: '薄雾',
    description: '中性纸面、靛蓝强调与克制的层次。',
  },
] as const;

/** An identifier from the interface theme registry. */
export type InterfaceThemeId = (typeof INTERFACE_THEMES)[number]['id'];

/** The theme used until a workspace chooses another one. */
export const DEFAULT_INTERFACE_THEME: InterfaceThemeId = 'mist';

/** Attribute on the document element that selects the interface theme. */
export const INTERFACE_THEME_ATTRIBUTE = 'data-ui-theme';

/** Key of the device-side mirror used by the pre-paint script. */
export const INTERFACE_THEME_CACHE_KEY = 'orgdown.interfaceTheme';

/** Whether a stored value names a registered theme. */
export const isInterfaceThemeId = (value: unknown): value is InterfaceThemeId =>
  typeof value === 'string' &&
  INTERFACE_THEMES.some((theme) => theme.id === (value as InterfaceThemeId));

/**
 * Applies the visual language without touching the light/dark class.
 *
 * @param root - The document element.
 * @param theme - A registered interface theme.
 */
export const applyInterfaceTheme = (root: HTMLElement, theme: InterfaceThemeId): void => {
  root.setAttribute(INTERFACE_THEME_ATTRIBUTE, theme);
};

/**
 * Mirrors the choice where the pre-paint script can read it.
 *
 * Storage failure is ignored for the same reason as the appearance cache: a
 * flash of the default theme is smaller than a workspace that will not open.
 *
 * @param theme - The selected interface theme.
 */
export const cacheInterfaceTheme = (theme: InterfaceThemeId): void => {
  try {
    globalThis.localStorage?.setItem(INTERFACE_THEME_CACHE_KEY, theme);
  } catch {
    // Storage is a convenience here, not the source of truth.
  }
};
