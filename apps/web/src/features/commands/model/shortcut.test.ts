import { describe, expect, it } from 'vitest';
import { matchesShortcut, parseShortcut, type KeyStroke } from './shortcut';

const stroke = (overrides: Partial<KeyStroke> = {}): KeyStroke => ({
  key: 'p',
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...overrides,
});

describe('parseShortcut', () => {
  it('parses modifiers and key in any order of tokens', () => {
    expect(parseShortcut('Mod+Shift+P')).toEqual({
      key: 'p',
      mod: true,
      shift: true,
      alt: false,
    });
  });

  it('parses a bare key', () => {
    expect(parseShortcut('Enter')).toEqual({
      key: 'enter',
      mod: false,
      shift: false,
      alt: false,
    });
  });

  it('rejects a specification with an unknown modifier', () => {
    expect(parseShortcut('Mod+Foo+P')).toBeNull();
  });

  it('rejects an empty specification', () => {
    expect(parseShortcut('')).toBeNull();
    expect(parseShortcut('+')).toBeNull();
  });
});

describe('matchesShortcut', () => {
  const palette = parseShortcut('Mod+Shift+P');
  const search = parseShortcut('Mod+K');

  it('accepts either platform modifier, so one spec works on both systems', () => {
    if (palette === null || search === null) {
      throw new Error('Fixture shortcuts must parse.');
    }

    expect(matchesShortcut(stroke({ metaKey: true, shiftKey: true }), palette)).toBe(true);
    expect(matchesShortcut(stroke({ ctrlKey: true, shiftKey: true }), palette)).toBe(true);
    expect(matchesShortcut(stroke({ key: 'k', metaKey: true }), search)).toBe(true);
    expect(matchesShortcut(stroke({ key: 'k', ctrlKey: true }), search)).toBe(true);
  });

  it('rejects a missing modifier', () => {
    if (palette === null) {
      throw new Error('Fixture shortcut must parse.');
    }

    expect(matchesShortcut(stroke({ metaKey: true }), palette)).toBe(false);
  });

  it('rejects an extra modifier', () => {
    if (search === null) {
      throw new Error('Fixture shortcut must parse.');
    }

    expect(matchesShortcut(stroke({ key: 'k', metaKey: true, shiftKey: true }), search)).toBe(
      false,
    );
  });

  it('matches a bare key only when no modifier is held', () => {
    const enter = parseShortcut('Enter');
    if (enter === null) {
      throw new Error('Fixture shortcut must parse.');
    }

    expect(matchesShortcut(stroke({ key: 'Enter' }), enter)).toBe(true);
    expect(matchesShortcut(stroke({ key: 'Enter', shiftKey: true }), enter)).toBe(false);
  });
});
