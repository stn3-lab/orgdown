/**
 * Scrolling the thing under a drag (`F-CI-003`, `ADR-0113`).
 *
 * A drag has to be able to reach content that is not on screen: Apple's guidance
 * is that "when people drag an item within a scrolling container that has a lot
 * of content, the content can **automatically scroll** as people move the item
 * over it", and that this stops when the drag leaves the container (R71). Without
 * it, moving a block from the top of a long note to the bottom is two gestures
 * and a scroll wheel in the middle.
 *
 * Two pieces, both here rather than in the editor, because the rule is about
 * drags and not about Org: how fast an edge scrolls, and which element under the
 * pointer is the one that can scroll.
 */

/** How close to an edge the pointer has to be before a drag scrolls. */
export const AUTO_SCROLL_MARGIN = 48;

/** The most one frame may scroll, in pixels. */
export const AUTO_SCROLL_MAX_STEP = 14;

/**
 * How far a drag should scroll this frame.
 *
 * Linear in how deep into the margin the pointer is, so the reader can feel the
 * difference between "nearly there" and "at the very edge", and capped so a
 * pointer dragged past the window does not fling the document away.
 *
 * @param y - Pointer y, in viewport coordinates.
 * @param top - The scroller's top edge, in viewport coordinates.
 * @param bottom - The scroller's bottom edge, in viewport coordinates.
 * @param margin - How close to an edge the pointer has to be.
 * @param maxStep - The most one frame may scroll.
 * @returns Pixels to scroll this frame, positive downwards; `0` in the middle.
 */
export const scrollStep = (
  y: number,
  top: number,
  bottom: number,
  margin: number = AUTO_SCROLL_MARGIN,
  maxStep: number = AUTO_SCROLL_MAX_STEP,
): number => {
  /*
   * A box with no room to spare has no margin: a short pane would otherwise be
   * permanently scrolling, because every pointer position in it is near an edge.
   */
  if (bottom - top <= margin * 2 || margin <= 0) {
    return 0;
  }

  /** How deep into the margin, as a fraction of it, capped at one. */
  const depth = (distance: number): number => Math.min(1, Math.max(0, distance / margin));

  if (y < top + margin) {
    return -Math.ceil(depth(top + margin - y) * maxStep);
  }
  if (y > bottom - margin) {
    return Math.ceil(depth(y - (bottom - margin)) * maxStep);
  }
  return 0;
};

/**
 * Whether an element is a scrollport.
 *
 * Measured rather than assumed: `overflow: hidden` also holds content taller than
 * its box, and scrolling that by hand is not something a drag should do.
 *
 * @param element - The element to look at.
 * @returns `true` when it can scroll vertically.
 */
const canScroll = (element: Element): boolean => {
  if (element.scrollHeight <= element.clientHeight + 1) {
    return false;
  }
  const overflow = globalThis.getComputedStyle?.(element).overflowY ?? '';
  return overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay';
};

/**
 * The scrollport a drag at these coordinates would scroll.
 *
 * The nearest scrollable *ancestor* of whatever is under the pointer, not the
 * editor and not the window: what a drag scrolls is the box the pointer is
 * inside, and a pointer that has left it — over the tab strip, over the rail —
 * scrolls nothing (R71: outside the container, "automatic scrolling is no longer
 * necessary").
 *
 * @param x - Pointer x, in viewport coordinates.
 * @param y - Pointer y, in viewport coordinates.
 * @returns The element to scroll, or `null` when there is nothing to scroll.
 */
export const scrollerUnder = (x: number, y: number): HTMLElement | null => {
  // jsdom implements neither; a drag there simply scrolls nothing.
  if (typeof globalThis.document?.elementFromPoint !== 'function') {
    return null;
  }

  let element: Element | null = document.elementFromPoint(x, y);
  while (element !== null) {
    if (canScroll(element)) {
      return element instanceof HTMLElement ? element : null;
    }
    element = element.parentElement;
  }
  return null;
};
