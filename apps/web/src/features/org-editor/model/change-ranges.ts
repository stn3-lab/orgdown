import type { Transaction } from '@codemirror/state';

/** A half-open source interval in document coordinates. */
export interface SourceRange {
  /** First character. */
  readonly from: number;
  /** First character after the range. */
  readonly to: number;
}

/**
 * Maps one source range through a transaction.
 *
 * Opposite association at each edge keeps a range from swallowing text inserted
 * exactly at its boundary.
 *
 * @param range - Range in the transaction's start state.
 * @param transaction - Document transaction.
 * @returns The same range in the result state.
 */
export const mapSourceRange = (
  range: SourceRange,
  transaction: Transaction,
): SourceRange => ({
  from: transaction.changes.mapPos(range.from, -1),
  to: transaction.changes.mapPos(range.to, 1),
});

/**
 * Whether any changed interval intersects one of the ranges.
 *
 * Zero-length changes count when their insertion point is inside or on an edge
 * of a range: new text there can change what a widget would draw.
 *
 * @param transaction - Document transaction.
 * @param ranges - Ranges in the transaction's start state.
 * @returns `true` when a change touches a range.
 */
export const changeTouchesRanges = (
  transaction: Transaction,
  ranges: readonly SourceRange[],
): boolean => {
  if (ranges.length === 0) {
    return false;
  }
  let touched = false;
  transaction.changes.iterChanges((fromA, toA) => {
    if (touched) {
      return;
    }
    touched = ranges.some((range) => fromA <= range.to && toA >= range.from);
  });
  return touched;
};
