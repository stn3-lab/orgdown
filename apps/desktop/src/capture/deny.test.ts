import { describe, expect, it } from 'vitest';
import { appSegments, isContextWithheld } from './deny.js';

describe('appSegments', () => {
  it('splits an identifier into the words it is built from', () => {
    expect(appSegments('com.1password.1password')).toEqual(['com', '1password', '1password']);
    expect(appSegments('KeePassXC')).toEqual(['keepassxc']);
  });
});

describe('isContextWithheld', () => {
  it('refuses a password manager', () => {
    // Reading a clipboard or a window while a vault is in front is the case the
    // rule exists for.
    expect(isContextWithheld({ app: 'com.1password.1password', windowTitle: null })).toBe(true);
    expect(isContextWithheld({ app: 'com.bitwarden.desktop', windowTitle: null })).toBe(true);
    expect(isContextWithheld({ app: 'org.keepassxc.KeePassXC', windowTitle: null })).toBe(true);
    expect(isContextWithheld({ app: 'com.apple.Passwords', windowTitle: null })).toBe(true);
  });

  it('matches whole segments rather than substrings', () => {
    // A bookmark keeper is not a password manager.
    expect(isContextWithheld({ app: 'com.example.bookkeeper', windowTitle: null })).toBe(false);
    expect(isContextWithheld({ app: 'firefox', windowTitle: '间隔重复 - 维基百科' })).toBe(false);
  });

  it('refuses a private-browsing window', () => {
    expect(isContextWithheld({ app: 'chrome', windowTitle: '新标签页 - 无痕模式' })).toBe(true);
    expect(isContextWithheld({ app: 'firefox', windowTitle: 'Private Browsing' })).toBe(true);
    expect(isContextWithheld({ app: 'msedge', windowTitle: 'New tab - InPrivate' })).toBe(true);
  });

  it('allows everything ordinary, including nothing at all', () => {
    expect(isContextWithheld({ app: null, windowTitle: null })).toBe(false);
    expect(isContextWithheld({ app: 'com.apple.Safari', windowTitle: null })).toBe(false);
    expect(isContextWithheld({ app: null, windowTitle: '草稿.org' })).toBe(false);
  });
});
