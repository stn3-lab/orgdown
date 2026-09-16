import { describe, expect, it } from 'vitest';
import { revealOffset } from './reveal';

/** A pane showing one 400px screen, scrolled to its top. */
const PANE = { height: 400, scrollTop: 0 };

describe('revealing the current row', () => {
  it('leaves a row that is already on screen alone', () => {
    expect(revealOffset(PANE, { top: 120, height: 30 })).toBeNull();
  });

  it('brings a row below the pane up, keeping a margin under it', () => {
    // 600 is 200 past the bottom edge: the pane ends up showing 218..618.
    expect(revealOffset(PANE, { top: 600, height: 30 })).toBe(242);
  });

  it('brings a row above the pane down, keeping a margin over it', () => {
    expect(revealOffset({ height: 400, scrollTop: 300 }, { top: 250, height: 30 })).toBe(238);
  });

  it('stops at the top of the list', () => {
    // A row at the very beginning cannot be given a margin above it.
    expect(revealOffset({ height: 400, scrollTop: 200 }, { top: 0, height: 30 })).toBe(0);
  });

  it('reads a row that is only just past the margin as out of sight', () => {
    // Flush against the edge reads as clipped; half a row of air is the point.
    expect(revealOffset(PANE, { top: 6, height: 30 })).toBe(0);
    expect(revealOffset(PANE, { top: 380, height: 30 })).toBe(22);
  });
});
