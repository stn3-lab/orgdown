import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyAppearance,
  cacheAppearancePreference,
  isAppearancePreference,
  resolveAppearance,
} from './appearance';

/** A stand-in for the browser's storage, which jsdom does not provide here. */
const fakeStorage = () => {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    entries,
  };
};

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resolveAppearance', () => {
  it('follows the system when that is what was asked for', () => {
    expect(resolveAppearance('system', true)).toBe('dark');
    expect(resolveAppearance('system', false)).toBe('light');
  });

  it('lets an explicit choice win over the system', () => {
    // Someone who chose dark on a light machine meant it.
    expect(resolveAppearance('dark', false)).toBe('dark');
    expect(resolveAppearance('light', true)).toBe('light');
  });
});

describe('applyAppearance', () => {
  it('toggles the class the stylesheet keys off', () => {
    const root = document.createElement('html');

    applyAppearance(root, 'dark');
    expect(root.classList.contains('dark')).toBe(true);

    applyAppearance(root, 'light');
    expect(root.classList.contains('dark')).toBe(false);
  });
});

describe('isAppearancePreference', () => {
  it('accepts only the values we understand', () => {
    expect(isAppearancePreference('system')).toBe(true);
    expect(isAppearancePreference('dark')).toBe(true);
    expect(isAppearancePreference('sepia')).toBe(false);
    expect(isAppearancePreference(undefined)).toBe(false);
  });
});

describe('cacheAppearancePreference', () => {
  it('remembers the choice where the pre-paint script can read it', () => {
    cacheAppearancePreference('dark');

    expect(globalThis.localStorage.getItem('orgdown.appearance')).toBe('dark');
  });

  it('does not throw when storage refuses to write', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    });

    // A browser in private mode must still get a working app; the only cost is a
    // possible flash of the wrong theme.
    expect(() => {
      cacheAppearancePreference('dark');
    }).not.toThrow();
  });
});
