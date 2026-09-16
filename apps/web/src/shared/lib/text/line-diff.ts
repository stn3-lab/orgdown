/**
 * Comparing two versions of a text.
 *
 * Written for Agent mode, where a rewritten document is too much to accept or
 * reject as one lump (`F-IA-007` US-IA-007-006), and used again by version
 * history, where an old version has to be shown against the current one
 * (`F-OE-012`). Both ask the same question — what changed, in pieces a person
 * can answer one at a time — so they share one comparison.
 *
 * Agent mode asks for a whole document back, and a whole document is too much
 * to accept or reject as one lump: the point of the mode is "change these
 * three things", and the user has to be able to see the three things. So the
 * two versions are compared line by line and the result is a list of
 * **segments** — stretches that did not change, and stretches that did, each
 * carrying both versions.
 *
 * Segments rather than hunks with a fixed amount of context, because the model
 * has to be complete: applying a subset is walking the list and choosing a side
 * at each change, and rejecting everything has to give the original document
 * back byte for byte.
 *
 * A **change is one thing to agree to**, not one hunk: when a stretch of the
 * document is replaced line for line — the same number of lines on both sides —
 * each pair is its own change. Two edits next to each other (a heading level and
 * the wording of the line under it) are two things the user asked about
 * separately, and merging them would mean accepting both or neither. A stretch
 * whose two sides have different lengths stays one change, because there is no
 * honest way to pair a line that was deleted with one that was inserted.
 */

/** A stretch of the comparison. */
export type DiffSegment =
  | {
      readonly kind: 'same';
      readonly lines: readonly string[];
    }
  | {
      readonly kind: 'change';
      /** Stable within one comparison, so a view can track which ones are accepted. */
      readonly id: string;
      /** Lines as they were, empty for a pure insertion. */
      readonly before: readonly string[];
      /** Lines as they are proposed, empty for a pure deletion. */
      readonly after: readonly string[];
    };

/**
 * Above this many line pairs the comparison is skipped.
 *
 * The algorithm is quadratic, and a note with ten thousand lines would spend a
 * second of the user's time to save them from scrolling. Past the cap the whole
 * document is one change, which is honest: it says "this is not a small edit,
 * read it before you take it".
 */
const MAX_COMPARED_LINES = 2000;

/**
 * The longest common subsequence of two line arrays, as index pairs.
 *
 * @param left - Lines of the original.
 * @param right - Lines of the proposal.
 * @returns Pairs `[leftIndex, rightIndex]` that are equal in both, in order.
 */
const commonLines = (
  left: readonly string[],
  right: readonly string[],
): readonly (readonly [number, number])[] => {
  const rows = left.length + 1;
  const columns = right.length + 1;
  // `lengths[i][j]` is the LCS length of the tails, filled from the end so the
  // walk below can go forwards.
  const lengths: number[][] = Array.from({ length: rows }, () => new Array<number>(columns).fill(0));

  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      const row = lengths[i] as number[];
      row[j] =
        left[i] === right[j]
          ? (lengths[i + 1] as number[])[j + 1]! + 1
          : Math.max((lengths[i + 1] as number[])[j]!, row[j + 1]!);
    }
  }

  const pairs: (readonly [number, number])[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
      continue;
    }
    const down = (lengths[i + 1] as number[])[j] as number;
    const across = (lengths[i] as number[])[j + 1] as number;
    if (down >= across) {
      i += 1;
    } else {
      j += 1;
    }
  }

  return pairs;
};

/**
 * Compares two documents line by line.
 *
 * @param before - The document as it is.
 * @param after - The document as it is proposed.
 * @returns Segments covering both, in order.
 */
export const diffSegments = (before: string, after: string): readonly DiffSegment[] => {
  const left = before.split('\n');
  const right = after.split('\n');

  if (before === after) {
    return [{ kind: 'same', lines: left }];
  }

  if (left.length > MAX_COMPARED_LINES || right.length > MAX_COMPARED_LINES) {
    return [{ kind: 'change', id: 'change-1', before: left, after: right }];
  }

  const pairs = commonLines(left, right);
  const segments: DiffSegment[] = [];
  let changes = 0;
  let leftCursor = 0;
  let rightCursor = 0;
  let sameRun: string[] = [];

  const flushSame = (): void => {
    if (sameRun.length > 0) {
      segments.push({ kind: 'same', lines: sameRun });
      sameRun = [];
    }
  };

  /** Records what neither side had in common between two cursors. */
  const flushChange = (untilLeft: number, untilRight: number): void => {
    if (untilLeft === leftCursor && untilRight === rightCursor) {
      return;
    }
    flushSame();

    const beforeLines = left.slice(leftCursor, untilLeft);
    const afterLines = right.slice(rightCursor, untilRight);
    const record = (before: readonly string[], after: readonly string[]): void => {
      // A pair that came out identical is not a change: the comparison skipped
      // over it, and showing it as one would ask the user about nothing.
      if (before.length === after.length && before.every((line, index) => line === after[index])) {
        return;
      }
      changes += 1;
      segments.push({ kind: 'change', id: `change-${changes}`, before, after });
    };

    /*
     * Same length: one change per pair, so each edit can be judged on its own.
     * Different lengths: one change for the stretch, because a deletion next to
     * an insertion cannot be paired up honestly.
     */
    if (beforeLines.length > 1 && beforeLines.length === afterLines.length) {
      beforeLines.forEach((line, index) =>
        record([line], [afterLines[index] as string]),
      );
      return;
    }

    record(beforeLines, afterLines);
  };

  for (const [leftIndex, rightIndex] of pairs) {
    flushChange(leftIndex, rightIndex);
    sameRun.push(left[leftIndex] as string);
    leftCursor = leftIndex + 1;
    rightCursor = rightIndex + 1;
  }
  flushChange(left.length, right.length);
  flushSame();

  return segments;
};

/**
 * Builds one version of a document out of segments.
 *
 * This is the whole of "apply part of a proposal": walk the segments and take
 * the proposed side of a change only when the user accepted it. Passing an
 * empty set gives the original back, which is the property the tests lean on.
 *
 * @param segments - Segments from {@link diffSegments}.
 * @param accepted - Ids of the changes to take.
 * @returns The document text.
 */
export const composeSegments = (
  segments: readonly DiffSegment[],
  accepted: ReadonlySet<string>,
): string =>
  segments
    .flatMap((segment) =>
      segment.kind === 'same'
        ? [...segment.lines]
        : accepted.has(segment.id)
          ? [...segment.after]
          : [...segment.before],
    )
    .join('\n');
