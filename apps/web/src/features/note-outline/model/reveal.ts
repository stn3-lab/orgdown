/**
 * Keeping the current section visible in an outline pane (`ADR-0069`).
 *
 * A pane beside a long document is shorter than the document, so the row for
 * the section the caret is in can be above or below what the pane is showing.
 * Obsidian's Outline marks the current heading (R43) and Typora ships
 * "Highlight Current Header" as a command for exactly that reason (R48): a mark
 * you cannot see is not a mark.
 *
 * The correction is computed here, on numbers, rather than by asking the
 * browser to scroll the row into view: `scrollIntoView` walks up and scrolls
 * **every** scrollable ancestor, and the note page scrolls — so following the
 * caret would drag the document under the reader. Only the pane moves.
 */

/** A band of the pane's own scrollport, in the pane's coordinates. */
export interface RevealWindow {
  /** The scrollport's height. */
  readonly height: number;
  /** How far the scrollport is scrolled. */
  readonly scrollTop: number;
}

/** A row inside that scrollport, in the row's own offset coordinates. */
export interface RevealRow {
  /** The row's height. */
  readonly height: number;
  /** The row's top, as an offset inside the scrollport's content. */
  readonly top: number;
}

/**
 * How much margin a revealed row keeps above it.
 *
 * A row flush against the edge of the pane reads as clipped rather than as
 * found; half a row of air makes it read as the place you are.
 */
const MARGIN = 12;

/**
 * Where the pane should scroll for a row to be visible.
 *
 * @param window - The pane's scrollport.
 * @param row - The row to reveal.
 * @returns The `scrollTop` to set, or `null` when the row is already visible.
 */
export const revealOffset = (window: RevealWindow, row: RevealRow): number | null => {
  const visibleTop = window.scrollTop;
  const visibleBottom = window.scrollTop + window.height;

  if (row.top < visibleTop + MARGIN) {
    return Math.max(0, row.top - MARGIN);
  }
  if (row.top + row.height > visibleBottom - MARGIN) {
    return row.top + row.height - window.height + MARGIN;
  }
  return null;
};
