import { describe, expect, it, vi } from 'vitest';
import { syncNativeAppearance } from './native-appearance';

describe('syncNativeAppearance', () => {
  it('passes the unresolved workspace preference to the shell', () => {
    const setAppearance = vi.fn();

    syncNativeAppearance('system', { orgdownShell: { setAppearance } });

    expect(setAppearance).toHaveBeenCalledWith('system');
  });

  it('does nothing outside the desktop shell', () => {
    expect(() => syncNativeAppearance('dark', {})).not.toThrow();
    expect(() => syncNativeAppearance('dark', { orgdownShell: null })).not.toThrow();
  });

  it('ignores an incomplete shell bridge', () => {
    expect(() => syncNativeAppearance('light', { orgdownShell: { workspace: {} } })).not.toThrow();
    expect(() =>
      syncNativeAppearance('light', { orgdownShell: { setAppearance: 'not-a-function' } }),
    ).not.toThrow();
  });
});
