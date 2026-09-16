import { describe, expect, it } from 'vitest';
import { lineRangeOfSelection } from './selection-line-range';

const CONTENT = 'one\ntwo\nthree';

describe('lineRangeOfSelection', () => {
  it('covers the caret line when there is no selection', () => {
    expect(lineRangeOfSelection(CONTENT, 0, 0)).toEqual({ fromLine: 0, toLine: 0 });
    expect(lineRangeOfSelection(CONTENT, 5, 5)).toEqual({ fromLine: 1, toLine: 1 });
  });

  it('covers every line a selection touches', () => {
    // From the middle of line 0 to the middle of line 2.
    expect(lineRangeOfSelection(CONTENT, 1, 9)).toEqual({ fromLine: 0, toLine: 2 });
  });

  it('does not spill onto the next line when the selection ends at a break', () => {
    // Offset 3 is the newline itself, so the selection is still line 0.
    expect(lineRangeOfSelection(CONTENT, 0, 3)).toEqual({ fromLine: 0, toLine: 0 });
  });

  it('handles the end of the text and out-of-range offsets', () => {
    expect(lineRangeOfSelection(CONTENT, 13, 13)).toEqual({ fromLine: 2, toLine: 2 });
    expect(lineRangeOfSelection(CONTENT, 99, 120)).toEqual({ fromLine: 2, toLine: 2 });
  });

  it('handles an empty value', () => {
    expect(lineRangeOfSelection('', 0, 0)).toEqual({ fromLine: 0, toLine: 0 });
  });
});
