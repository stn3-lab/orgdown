/** A line range, zero-based and inclusive at both ends. */
export interface LineRange {
  readonly fromLine: number;
  readonly toLine: number;
}

/**
 * Finds the lines a textarea selection touches.
 *
 * Off-by-one here is the difference between indenting the caret's line and
 * indenting the previous one, so the arithmetic lives in one tested place.
 *
 * @param value - Current textarea value.
 * @param selectionStart - Selection start offset.
 * @param selectionEnd - Selection end offset.
 * @returns The inclusive line range covering the selection.
 */
export const lineRangeOfSelection = (
  value: string,
  selectionStart: number,
  selectionEnd: number,
): LineRange => {
  const clampedStart = Math.max(0, Math.min(selectionStart, value.length));
  const clampedEnd = Math.max(clampedStart, Math.min(selectionEnd, value.length));

  const rangeStart = value.lastIndexOf('\n', Math.max(clampedStart - 1, 0)) + 1;
  const nextBreak = value.indexOf('\n', clampedEnd);
  const rangeEnd = nextBreak === -1 ? value.length : nextBreak;

  return {
    fromLine: countLinesBefore(value, rangeStart),
    toLine: countLinesBefore(value, rangeEnd),
  };
};

/**
 * Counts the line breaks before an offset.
 * @param value - Text to scan.
 * @param offset - Character offset.
 * @returns The zero-based line index of that offset.
 */
const countLinesBefore = (value: string, offset: number): number => {
  let lines = 0;
  for (let index = 0; index < offset; index += 1) {
    if (value[index] === '\n') {
      lines += 1;
    }
  }
  return lines;
};
