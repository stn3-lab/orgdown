import { describe, expect, it } from 'vitest';
import {
  applySourceFrameStyle,
  DEFAULT_SOURCE_FRAME_STYLE,
  isSourceFrameStyle,
  SOURCE_FRAME_STYLES,
} from './source-frame-style';

describe('source frame style', () => {
  it('offers the two frame treatments and starts dashed', () => {
    expect(SOURCE_FRAME_STYLES).toEqual(['dashed', 'solid']);
    expect(DEFAULT_SOURCE_FRAME_STYLE).toBe('dashed');
  });

  it('refuses values it cannot draw', () => {
    expect(isSourceFrameStyle('dashed')).toBe(true);
    expect(isSourceFrameStyle('solid')).toBe(true);
    expect(isSourceFrameStyle('dotted')).toBe(false);
    expect(isSourceFrameStyle(undefined)).toBe(false);
  });

  it('applies the chosen style where the editor theme reads it', () => {
    const root = document.createElement('html');

    applySourceFrameStyle(root, 'solid');
    expect(root.dataset.sourceFrameStyle).toBe('solid');

    applySourceFrameStyle(root, 'dashed');
    expect(root.dataset.sourceFrameStyle).toBe('dashed');
  });
});
