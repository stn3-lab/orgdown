import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_SCROLL_MARGIN,
  AUTO_SCROLL_MAX_STEP,
  scrollStep,
  scrollerUnder,
} from './auto-scroll';

/** A box on screen: a scroller with content taller than it is. */
const box = (scrollable: boolean): HTMLElement => {
  const outer = document.createElement('div');
  Object.defineProperty(outer, 'clientHeight', { value: scrollable ? 200 : 0 });
  Object.defineProperty(outer, 'scrollHeight', { value: scrollable ? 1000 : 0 });
  outer.style.overflowY = 'auto';
  const inner = document.createElement('p');
  inner.textContent = 'inside';
  outer.append(inner);
  document.body.append(outer);
  return inner;
};

/** Points the hit test at one element, as a browser would. */
const pointingAt = (element: Element | null): void => {
  document.elementFromPoint = vi.fn(() => element) as unknown as typeof document.elementFromPoint;
};

afterEach(() => {
  document.body.innerHTML = '';
  delete (document as Partial<Document>).elementFromPoint;
});

describe('scrollStep', () => {
  const top = 0;
  const bottom = 400;

  it('says nothing in the middle of the box', () => {
    expect(scrollStep(200, top, bottom)).toBe(0);
    expect(scrollStep(AUTO_SCROLL_MARGIN, top, bottom)).toBe(0);
    expect(scrollStep(bottom - AUTO_SCROLL_MARGIN, top, bottom)).toBe(0);
  });

  it('scrolls up near the top and down near the foot', () => {
    expect(scrollStep(4, top, bottom)).toBeLessThan(0);
    expect(scrollStep(bottom - 4, top, bottom)).toBeGreaterThan(0);
  });

  it('ramps with how deep into the margin the pointer is, and stops at the cap', () => {
    /*
     * Linear in the depth so the reader can feel "nearly there" against "at the
     * very edge" (`ADR-0113`), and capped so a pointer dragged past the window
     * does not fling the document away.
     */
    const shallow = scrollStep(bottom - AUTO_SCROLL_MARGIN / 4, top, bottom);
    const deep = scrollStep(bottom - 1, top, bottom);

    expect(shallow).toBeGreaterThan(0);
    expect(deep).toBeGreaterThan(shallow);
    expect(deep).toBe(AUTO_SCROLL_MAX_STEP);
    // Past the edge entirely, the cap is what is left.
    expect(scrollStep(bottom + 500, top, bottom)).toBe(AUTO_SCROLL_MAX_STEP);
  });

  it('refuses a box with no room to spare', () => {
    // Otherwise every position inside a short pane is "near an edge" and the
    // content scrolls under a pointer that is doing nothing.
    expect(scrollStep(10, 0, AUTO_SCROLL_MARGIN * 2)).toBe(0);
    expect(scrollStep(10, 0, 40)).toBe(0);
  });
});

describe('scrollerUnder', () => {
  it('finds the scrollable box the pointer is inside', () => {
    const inside = box(true);
    pointingAt(inside);

    expect(scrollerUnder(10, 10)).toBe(inside.parentElement);
  });

  it('walks past a box that cannot scroll', () => {
    const inside = box(false);
    const scroller = document.createElement('div');
    Object.defineProperty(scroller, 'clientHeight', { value: 100 });
    Object.defineProperty(scroller, 'scrollHeight', { value: 500 });
    scroller.style.overflowY = 'scroll';
    scroller.append(inside.parentElement as HTMLElement);
    document.body.append(scroller);
    pointingAt(inside);

    // The inner box holds no more than it shows, so the drag scrolls the one
    // that does.
    expect(scrollerUnder(10, 10)).toBe(scroller);
  });

  it('finds nothing where the pointer is over no scrollport', () => {
    const loose = document.createElement('p');
    document.body.append(loose);
    pointingAt(loose);

    expect(scrollerUnder(10, 10)).toBeNull();
  });

  it('finds nothing where the environment has no hit test', () => {
    delete (document as Partial<Document>).elementFromPoint;

    expect(scrollerUnder(10, 10)).toBeNull();
  });
});
