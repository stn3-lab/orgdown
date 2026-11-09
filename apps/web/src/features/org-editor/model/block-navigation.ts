import type { Text } from '@codemirror/state';

/** One source range a drawn block occupies. */
export interface CoveredRange {
  readonly from: number;
  readonly to: number;
}

/**
 * Finds the drawn block immediately beside a caret line, if one is close enough
 * for vertical motion to enter it.
 *
 * `covered` is in document order. Searching all of it and slicing every gap
 * between the caret and each later block made one ArrowDown copy a large part of
 * the document repeatedly. A binary search selects the only candidate that can
 * be adjacent in the requested direction; only that candidate's gap is
 * inspected.
 *
 * @param doc - Current document text.
 * @param line - Line containing the caret.
 * @param covered - Folded block ranges in document order.
 * @param direction - `1` for down, `-1` for up.
 * @returns The block to enter, or `null` when prose separates it from the caret.
 */
export const adjacentCoveredRange = (
  doc: Text,
  line: { readonly from: number; readonly to: number },
  covered: readonly CoveredRange[],
  direction: 1 | -1,
): CoveredRange | null => {
  const threshold = direction === 1 ? line.to : line.from;
  let low = 0;
  let high = covered.length;

  /*
   * Down starts at the first block beginning at or after the caret line's end.
   * Up starts at the last block beginning at or before the caret line's start.
   */
  while (low < high) {
    const middle = (low + high) >>> 1;
    const range = covered[middle] as CoveredRange;
    if (direction === 1 ? range.from < threshold : range.from <= threshold) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  if (direction === 1) {
    const range = covered[low];
    if (range === undefined || range.from < threshold) {
      return null;
    }
    const gap = doc.sliceString(threshold, range.from);
    return /^\s*$/u.test(gap) ? range : null;
  }

  /*
   * A block that overlaps the caret line cannot be entered vertically. This is
   * rare because covered blocks are folded, but a caller can place a selection
   * anywhere, so walk back over any overlapping candidates.
   */
  for (let index = low - 1; index >= 0; index -= 1) {
    const range = covered[index] as CoveredRange;
    if (range.to > threshold) {
      continue;
    }
    const gap = doc.sliceString(range.to, threshold);
    return /^\s*$/u.test(gap) ? range : null;
  }
  return null;
};
