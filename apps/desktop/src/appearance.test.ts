import { describe, expect, it } from 'vitest';
import {
  applyNativeAppearance,
  type AppearancePreference,
  type NativeThemeTarget,
} from './appearance.js';

const nativeTheme = (themeSource: AppearancePreference = 'system'): NativeThemeTarget => ({
  themeSource,
});

describe('applyNativeAppearance', () => {
  it('passes the workspace preference through to AppKit', () => {
    const theme = nativeTheme('system');

    expect(applyNativeAppearance(theme, 'dark')).toBe(true);
    expect(theme.themeSource).toBe('dark');

    expect(applyNativeAppearance(theme, 'system')).toBe(true);
    expect(theme.themeSource).toBe('system');
  });

  it('ignores values the renderer is not allowed to choose', () => {
    const theme = nativeTheme('dark');

    expect(applyNativeAppearance(theme, 'sepia')).toBe(false);
    expect(applyNativeAppearance(theme, undefined)).toBe(false);
    expect(theme.themeSource).toBe('dark');
  });
});
