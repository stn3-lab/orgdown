/**
 * Zooming and fitting a workbench (`F-OE-013`, `ADR-0137`).
 *
 * The canvas is infinite in the sense that matters: a workbench of thirty
 * materials is wider than any window, so being able to make it smaller, bigger,
 * and *fit* is what makes it a canvas rather than a box with a scrollbar.
 *
 * Everything here is arithmetic on points, so the rules are testable without a
 * browser: how far a zoom step goes, where the view has to move so the thing
 * under the pointer stays under the pointer, and what scale puts every card on
 * screen.
 *
 * Coordinates, in one place so nothing has to guess:
 *
 * * **canvas coordinates** — where a card sits (`position`, from the layout
 *   file), measured from the canvas' own origin;
 * * **screen coordinates** — where it lands in the window, relative to the
 *   canvas' top-left corner: `screen = canvas * zoom + pan`.
 */

import { CLUSTER_CARD_SIZE, type CanvasPoint } from './cluster-layout';

/** Smallest and largest scale the canvas offers. */
export const ZOOM_MIN = 0.4;
export const ZOOM_MAX = 2.5;

/** How much one press of `+` or `−` changes the scale. */
export const ZOOM_STEP = 1.2;

/** Where the view is: the scale, and the screen offset of the canvas origin. */
export interface CanvasView {
  readonly zoom: number;
  readonly pan: CanvasPoint;
}

/** Keeps a scale inside the range the controls promise. */
export const clampZoom = (zoom: number): number =>
  Number.isFinite(zoom) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)) : 1;

/**
 * One step of the `+` / `−` controls.
 *
 * @param zoom - Where the scale is now.
 * @param direction - `1` to zoom in, `-1` to zoom out.
 * @returns The new scale, clamped.
 */
export const zoomBy = (zoom: number, direction: 1 | -1): number =>
  clampZoom(clampZoom(zoom) * (direction === 1 ? ZOOM_STEP : 1 / ZOOM_STEP));

/**
 * Where the view lands when the scale changes under a fixed point.
 *
 * The point under the pointer is what the gesture is about — a trackpad pinch
 * that scrolled the content away from the fingers is the classic way to make a
 * canvas feel broken — so the pan is corrected by exactly the amount the scale
 * moved that point.
 *
 * @param view - Where the view is now.
 * @param pointer - The point to hold still, **screen** coordinates.
 * @param nextZoom - The scale to move to.
 * @returns The view with the same point under the pointer.
 */
export const zoomAt = (view: CanvasView, pointer: CanvasPoint, nextZoom: number): CanvasView => {
  const zoom = clampZoom(nextZoom);
  const ratio = zoom / clampZoom(view.zoom);
  return {
    zoom,
    pan: {
      x: pointer.x - (pointer.x - view.pan.x) * ratio,
      y: pointer.y - (pointer.y - view.pan.y) * ratio,
    },
  };
};

/** How far the canvas reaches, in canvas coordinates. */
export interface CanvasBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * The box every card fits in.
 *
 * @param positions - Where each node sits.
 * @param cardSize - The card's size, since a node's extent is not a point.
 * @returns The bounds, or `null` for a canvas with no cards on it.
 */
export const contentBounds = (
  positions: ReadonlyMap<string, CanvasPoint>,
  cardSize: { readonly width: number; readonly height: number } = CLUSTER_CARD_SIZE,
): CanvasBounds | null => {
  if (positions.size === 0) {
    return null;
  }
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of positions.values()) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x + cardSize.width);
    maxY = Math.max(maxY, point.y + cardSize.height);
  }
  return { minX, minY, maxX, maxY };
};

/**
 * The view that puts every card on screen.
 *
 * Centred, with a margin, and never zoomed past the limits the controls promise:
 * a fit that magnified a two-card board to 250% would be a fit that showed less
 * than the board.
 *
 * @param positions - Where each node sits.
 * @param viewport - The visible size of the canvas, in screen pixels.
 * @param margin - Space to leave around the content.
 * @returns The view, or `null` when there is nothing to fit — no cards, or a
 *   canvas nobody has measured yet (which is what a test environment is).
 */
export const fitToView = (
  positions: ReadonlyMap<string, CanvasPoint>,
  viewport: { readonly width: number; readonly height: number },
  margin = 32,
): CanvasView | null => {
  const bounds = contentBounds(positions);
  if (bounds === null || viewport.width <= 0 || viewport.height <= 0) {
    return null;
  }
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const zoom = clampZoom(
    Math.min((viewport.width - margin * 2) / width, (viewport.height - margin * 2) / height),
  );
  return {
    zoom,
    pan: {
      x: viewport.width / 2 - ((bounds.minX + bounds.maxX) / 2) * zoom,
      y: viewport.height / 2 - ((bounds.minY + bounds.maxY) / 2) * zoom,
    },
  };
};
