import { describe, expect, it } from 'vitest';
import { ACTIVE_SCALE, DOCK_SCALE, dockScale, tickMagnification } from './dock-scale';

describe('dockScale', () => {
  it('grows the mark under the pointer by the whole amount', () => {
    expect(dockScale(4, 4)).toBe(DOCK_SCALE);
  });

  it('grows the neighbours less, the further they are', () => {
    expect(dockScale(5, 4)).toBeGreaterThan(dockScale(6, 4));
    expect(dockScale(6, 4)).toBeGreaterThan(dockScale(7, 4));
    expect(dockScale(7, 4)).toBeGreaterThan(1);
  });

  it('is the plain size past the neighbourhood', () => {
    // Past the neighbourhood the rail is its normal self again, which is what
    // keeps the effect a magnifying glass rather than a wave.
    expect(dockScale(20, 5)).toBe(1);
  });

  it('is the plain size when nothing is hovered', () => {
    expect(dockScale(3, null)).toBe(1);
  });
});

describe('tickMagnification', () => {
  it('draws the mark you are standing on a size larger than the rest', () => {
    expect(tickMagnification(4, null, true)).toBe(ACTIVE_SCALE);
    expect(tickMagnification(4, null, false)).toBe(1);
  });

  it('keeps a magnified mark inside the rail it lives in', () => {
    expect(tickMagnification(4, 4, true)).toBe(DOCK_SCALE);
    expect(tickMagnification(4, 4, false)).toBe(DOCK_SCALE);
  });
});
