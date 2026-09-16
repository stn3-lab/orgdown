/**
 * The dock effect: a hand-sized target inside a column of hairlines.
 *
 * A scale is read at a glance and pointed at with a hand, and those two want
 * different sizes: a graduation is a hairline, a target is a fingertip. Growing
 * the graduation the pointer is on — and, with a falloff, its neighbours — is
 * Apple's own answer in the Dock, and it is the answer that leaves the column
 * still: the growth is a `transform` inside a lane whose size never changes, so
 * nothing slides out from under the pointer.
 *
 * The numbers live here rather than in the rail that first needed them because
 * two rails now need them: the timeline's ruler of days (`ADR-0034`) and the
 * outline's ruler of sections (`ADR-0092`).
 */

/**
 * How much a graduation grows when the pointer is on it.
 *
 * Capped by the rail's own width rather than by taste: a long graduation grows
 * towards the rail's far edge, and one that is cut off is one that cannot be
 * aimed at.
 */
export const DOCK_SCALE = 1.8;

/**
 * How much the graduation the reader is standing on grows.
 *
 * It stays magnified for as long as it is the current one, not only while a
 * pointer is on it, which is what makes the position findable while the content
 * moves behind it: the eye follows the one mark that is a size larger.
 */
export const ACTIVE_SCALE = 1.5;

/** How much of that growth each neighbour keeps, one step further away. */
const NEIGHBOUR_FALLOFF = 0.45;

/** How far the magnification reaches, in marks. */
const NEIGHBOURHOOD = 4;

/**
 * How big a graduation is drawn, given how close the pointer is to it.
 *
 * The pointer's *index* rather than its exact position: the marks sit a few
 * pixels apart, so "the one under the pointer and its neighbours" has the same
 * shape as a distance-based falloff and needs no measuring on every pointer
 * move.
 *
 * @param index - The mark's position in the rail.
 * @param hovered - The mark the pointer is on, or `null`.
 * @returns A scale for the mark, `1` when nothing is hovered.
 */
export const dockScale = (index: number, hovered: number | null): number => {
  if (hovered === null) {
    return 1;
  }
  const distance = Math.abs(index - hovered);
  if (distance > NEIGHBOURHOOD) {
    return 1;
  }
  return 1 + (DOCK_SCALE - 1) * NEIGHBOUR_FALLOFF ** distance;
};

/**
 * How big a graduation is actually drawn: current, magnified by the pointer, or
 * both, capped so the rail's own width stays the only limit.
 *
 * @param index - The mark's position in the rail.
 * @param hovered - The mark the pointer is on, or `null`.
 * @param isActive - Whether this is the mark the reader is standing on.
 * @returns A scale for the mark, `1` when it is neither current nor near the pointer.
 */
export const tickMagnification = (
  index: number,
  hovered: number | null,
  isActive: boolean,
): number => Math.min(DOCK_SCALE, (isActive ? ACTIVE_SCALE : 1) * dockScale(index, hovered));
