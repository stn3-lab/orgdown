import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyInterfaceTheme,
  DEFAULT_INTERFACE_THEME,
  INTERFACE_THEME_CACHE_KEY,
  isInterfaceThemeId,
  cacheInterfaceTheme,
} from './interface-theme';

describe('interface themes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('accepts registered themes and rejects unknown ones', () => {
    expect(isInterfaceThemeId(DEFAULT_INTERFACE_THEME)).toBe(true);
    expect(isInterfaceThemeId('future-theme')).toBe(false);
    expect(isInterfaceThemeId(null)).toBe(false);
  });

  it('selects the theme with a document attribute, not the appearance class', () => {
    const root = document.createElement('div');
    root.classList.add('dark');

    applyInterfaceTheme(root, DEFAULT_INTERFACE_THEME);

    expect(root.getAttribute('data-ui-theme')).toBe(DEFAULT_INTERFACE_THEME);
    expect(root.classList.contains('dark')).toBe(true);
  });

  it('mirrors the selected theme for the pre-paint script', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    });

    cacheInterfaceTheme(DEFAULT_INTERFACE_THEME);
    expect(localStorage.getItem(INTERFACE_THEME_CACHE_KEY)).toBe(DEFAULT_INTERFACE_THEME);
  });
});
