/**
 * Dropping one thing on a note (`F-CI-003` US-CI-003.4, `ADR-0111`).
 *
 * A block drag is a **pointer** gesture rather than a browser drag: the handle
 * captures the pointer (`ADR-0094`), so the events never reach the tab strip and
 * the strip cannot be a drop target in the browser's own sense. What the two
 * surfaces share instead is one attribute name and one hit test — the strip says
 * "this element stands for the note with this slug", and the gesture asks the
 * document what is under the pointer.
 *
 * That keeps the two features apart on purpose: the editor knows nothing about
 * tabs, and the strip knows nothing about blocks.
 */

/** The attribute an element carries to stand for a note a drag can land on. */
export const NOTE_DROP_ATTRIBUTE = 'data-org-note-drop';

/** The attribute the element under a drag carries while it is under it. */
export const NOTE_DROP_OVER_ATTRIBUTE = 'data-org-note-drop-over';

/**
 * What a drop would do, as the element under the pointer says it.
 *
 * Apple's guidance asks for the destination to show what will happen rather than
 * only that something will: a drag within one container moves, and "when people
 * hold the Option key while dragging, they can force a drag-and-drop operation
 * within the same container to behave like a copy" (R71). The pointer over a tab
 * is the same question, so the same two words are the answer.
 */
export type NoteDropMode = 'move' | 'copy';

/**
 * What a surface spreads on an element to make it a note's drop target.
 *
 * @param slug - The note the element stands for.
 * @returns The attribute to spread.
 */
export const noteDropTarget = (slug: string): Record<string, string> => ({
  [NOTE_DROP_ATTRIBUTE]: slug,
});

/** The element currently marked as being under the pointer. */
let marked: Element | null = null;

/**
 * The note drop target under a pair of viewport coordinates.
 *
 * @param x - Pointer x, in viewport coordinates.
 * @param y - Pointer y, in viewport coordinates.
 * @returns The element standing for a note, or `null`.
 */
const targetAt = (x: number, y: number): Element | null => {
  // jsdom implements neither; a gesture there simply finds nothing.
  if (typeof document.elementFromPoint !== 'function') {
    return null;
  }
  return document.elementFromPoint(x, y)?.closest(`[${NOTE_DROP_ATTRIBUTE}]`) ?? null;
};

/**
 * Marks the note a dragged thing is over, and unmarks the one before it.
 *
 * The mark is an attribute rather than state in either feature: the element that
 * stands for the note draws its own highlight from it, and a drag that ends
 * anywhere unmarks it. The note being written is skipped — a block cannot be
 * carried to the note it is already in, which is also why the note picker offers
 * every note but this one.
 *
 * @param x - Pointer x, in viewport coordinates.
 * @param y - Pointer y, in viewport coordinates.
 * @param current - The note the drag started in, or `null` for none.
 * @param mode - What the drop would do (`move` unless Option is held).
 * @returns The slug of the note under the pointer, or `null` when there is none.
 */
export const markNoteUnderPointer = (
  x: number,
  y: number,
  current: string | null,
  mode: NoteDropMode = 'move',
): string | null => {
  const found = targetAt(x, y);
  const slug = found?.getAttribute(NOTE_DROP_ATTRIBUTE) ?? null;
  const target = slug !== null && slug !== '' && slug !== current ? found : null;

  if (marked !== target) {
    marked?.removeAttribute(NOTE_DROP_OVER_ATTRIBUTE);
    marked = target;
    target?.setAttribute(NOTE_DROP_OVER_ATTRIBUTE, mode);
  } else if (target !== null && target.getAttribute(NOTE_DROP_OVER_ATTRIBUTE) !== mode) {
    // The Option key can go down or up mid-drag; the answer changes with it.
    target.setAttribute(NOTE_DROP_OVER_ATTRIBUTE, mode);
  }
  return target === null ? null : slug;
};

/**
 * Unmarks whatever was marked: the drag is over, wherever it ended.
 */
export const clearNoteUnderPointer = (): void => {
  marked?.removeAttribute(NOTE_DROP_OVER_ATTRIBUTE);
  marked = null;
};
