import { describe, expect, it } from 'vitest';
import { CLUSTER_CARD_SIZE, type CanvasPoint } from './cluster-layout';
import {
  clampZoom,
  contentBounds,
  fitToView,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
  zoomAt,
  zoomBy,
} from './cluster-view';

const card = CLUSTER_CARD_SIZE;

describe('clampZoom', () => {
  it('keeps the scale inside what the controls promise', () => {
    expect(clampZoom(1)).toBe(1);
    expect(clampZoom(ZOOM_MIN / 2)).toBe(ZOOM_MIN);
    expect(clampZoom(ZOOM_MAX * 2)).toBe(ZOOM_MAX);
    // A file somebody edited is not a reason to draw nothing at all.
    expect(clampZoom(Number.NaN)).toBe(1);
  });
});

describe('zoomBy', () => {
  it('steps by a fixed ratio, and stops at the ends', () => {
    expect(zoomBy(1, 1)).toBeCloseTo(ZOOM_STEP, 5);
    expect(zoomBy(1, -1)).toBeCloseTo(1 / ZOOM_STEP, 5);
    // Two steps out and one back is not the same as one step out — which is what
    // a ratio means, and why the buttons feel like every other zoom control.
    expect(zoomBy(zoomBy(1, 1), -1)).toBeCloseTo(1, 5);
    expect(zoomBy(ZOOM_MAX, 1)).toBe(ZOOM_MAX);
    expect(zoomBy(ZOOM_MIN, -1)).toBe(ZOOM_MIN);
  });
});

describe('zoomAt', () => {
  it('holds the point under the pointer still', () => {
    /*
     * A pinch that scrolled the content away from the fingers is the classic way
     * to make a canvas feel broken: the screen point that was like
     * `canvas * zoom + pan` before has to be the same one after.
     */
    const view = { zoom: 1, pan: { x: 20, y: 10 } };
    const pointer = { x: 300, y: 200 };
    const canvasPoint = {
      x: (pointer.x - view.pan.x) / view.zoom,
      y: (pointer.y - view.pan.y) / view.zoom,
    };

    const next = zoomAt(view, pointer, 1.5);

    expect(next.zoom).toBe(1.5);
    expect(next.pan.x + canvasPoint.x * next.zoom).toBeCloseTo(pointer.x, 5);
    expect(next.pan.y + canvasPoint.y * next.zoom).toBeCloseTo(pointer.y, 5);
  });

  it('does not move the view when the scale cannot change', () => {
    const view = { zoom: ZOOM_MAX, pan: { x: 5, y: 7 } };

    expect(zoomAt(view, { x: 100, y: 100 }, ZOOM_MAX * 2)).toEqual(view);
  });
});

describe('contentBounds', () => {
  it('is the box every card fits in', () => {
    const positions = new Map<string, CanvasPoint>([
      ['a', { x: 48, y: 48 }],
      ['b', { x: 432, y: 224 }],
    ]);

    expect(contentBounds(positions)).toEqual({
      minX: 48,
      minY: 48,
      maxX: 432 + card.width,
      maxY: 224 + card.height,
    });
  });

  it('has nothing to say about an empty canvas', () => {
    expect(contentBounds(new Map())).toBeNull();
  });
});

describe('fitToView', () => {
  it('puts every card on screen, centred, with a margin', () => {
    const positions = new Map<string, CanvasPoint>([
      ['a', { x: 48, y: 48 }],
      ['b', { x: 48 + card.width + 96, y: 48 }],
    ]);
    const viewport = { width: 800, height: 600 };

    const view = fitToView(positions, viewport, 24);

    expect(view).not.toBeNull();
    const zoom = view?.zoom ?? 0;
    const bounds = contentBounds(positions);
    // Both ends inside the viewport…
    expect((bounds?.minX ?? 0) * zoom + (view?.pan.x ?? 0)).toBeGreaterThanOrEqual(24 - 0.001);
    expect((bounds?.maxX ?? 0) * zoom + (view?.pan.x ?? 0)).toBeLessThanOrEqual(800 - 24 + 0.001);
    expect((bounds?.maxY ?? 0) * zoom + (view?.pan.y ?? 0)).toBeLessThanOrEqual(600 - 24 + 0.001);
    // …and centred: the middle of the content is the middle of the window.
    expect(((bounds?.minX ?? 0) + (bounds?.maxX ?? 0)) / 2 * zoom + (view?.pan.x ?? 0)).toBeCloseTo(
      400,
      5,
    );
  });

  it('does not magnify a small board past its limits', () => {
    // Two cards on a huge window: a fit that zoomed to 300% would show *less* of
    // the board than 100% does.
    const positions = new Map<string, CanvasPoint>([['a', { x: 48, y: 48 }]]);

    expect(fitToView(positions, { width: 4000, height: 3000 })?.zoom).toBe(ZOOM_MAX);
  });

  it('has nothing to fit on an empty canvas, or into an unmeasured one', () => {
    // A canvas nobody has measured is what a test environment is (`ADR-0137`):
    // fitting into a 0×0 box would produce a scale nobody could use.
    expect(fitToView(new Map(), { width: 800, height: 600 })).toBeNull();
    expect(fitToView(new Map([['a', { x: 0, y: 0 }]]), { width: 0, height: 0 })).toBeNull();
  });
});
