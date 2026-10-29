import { describe, expect, it } from 'vitest';
import { isImeComposing } from './ime';

describe('isImeComposing', () => {
  it('is true while a composition is in progress', () => {
    expect(isImeComposing({ isComposing: true })).toBe(true);
  });

  it('is true for the press an input method consumed, even when the flag says otherwise', () => {
    // Safari and some Chromium input methods report the committing Enter with
    // `isComposing: false` and keyCode 229 (`ADR-0287`).
    expect(isImeComposing({ isComposing: false, keyCode: 229 })).toBe(true);
  });

  it('is false for an ordinary press', () => {
    expect(isImeComposing({ isComposing: false, keyCode: 13 })).toBe(false);
  });

  it("reads React's synthetic event through the native one it wraps", () => {
    expect(isImeComposing({ nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposing({ nativeEvent: { keyCode: 229 } })).toBe(true);
    expect(isImeComposing({ nativeEvent: { isComposing: false, keyCode: 13 } })).toBe(false);
  });
});
