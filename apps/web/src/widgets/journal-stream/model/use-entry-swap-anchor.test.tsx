import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { useEntrySwapAnchor } from './use-entry-swap-anchor';

interface SwapControls {
  beforeSwap?: (surface: HTMLElement) => void;
  afterSwap?: () => void;
  afterLayout?: () => void;
}

interface ObserverRecord {
  readonly callback: ResizeObserverCallback;
  observer: ResizeObserver;
  readonly targets: Element[];
}

let observers: ObserverRecord[] = [];

class ResizeObserverStub implements ResizeObserver {
  private readonly targets: Element[] = [];

  private readonly record: ObserverRecord;

  constructor(record: ObserverRecord) {
    this.record = record;
  }

  observe(target: Element): void {
    this.targets.push(target);
    this.record.targets.push(target);
  }

  unobserve(target: Element): void {
    const index = this.targets.indexOf(target);
    if (index >= 0) {
      this.targets.splice(index, 1);
    }
  }

  disconnect(): void {
    this.targets.length = 0;
    this.record.targets.length = 0;
  }
}

const rect = (top: number, height: number): DOMRect =>
  ({
    x: 0,
    y: top,
    top,
    right: 800,
    bottom: top + height,
    left: 0,
    width: 800,
    height,
    toJSON: () => ({}),
  }) as DOMRect;

interface ScrollHarness {
  readonly scroller: HTMLElement;
  readonly anchor: HTMLElement;
  setScrollTop: (value: number) => void;
  setFirstOffset: (value: number) => void;
  setFirstHeight: (value: number) => void;
  setAnchorOffset: (value: number) => void;
  setSourceLineOffset: (value: number) => void;
  readonly controls: SwapControls;
}

interface HarnessGeometry {
  readonly scrollTop?: number;
  readonly firstOffset?: number;
  readonly firstHeight?: number;
  readonly anchorOffset?: number;
  readonly withSourceLine?: boolean;
  readonly sourceLineOffset?: number;
}

/**
 * Renders the hook over a fake scrollport whose row position is derived from
 * scrollTop and a mutable content offset.
 */
const renderHarness = (geometry: HarnessGeometry = {}): ScrollHarness => {
  const controls: SwapControls = {};
  let scrollTop = geometry.scrollTop ?? 1000;
  let firstOffset = geometry.firstOffset ?? 900;
  let firstHeight = geometry.firstHeight ?? 300;
  let anchorOffset = geometry.anchorOffset ?? 1400;
  let sourceLineOffset = geometry.sourceLineOffset ?? 1413;

  const Harness = (): React.ReactElement => {
    const swap = useEntrySwapAnchor({ enabled: () => true });
    controls.beforeSwap = swap.beforeSwap;
    controls.afterSwap = swap.afterSwap;
    controls.afterLayout = swap.afterLayout;
    return (
      <div data-main-scroll>
        <div data-journal-stream>
          <div data-entry-id="before" />
          <div data-entry-id="anchor">
            {geometry.withSourceLine === true && <div data-org-source-line="7" />}
          </div>
        </div>
      </div>
    );
  };

  render(<Harness />);

  const scroller = document.querySelector('[data-main-scroll]') as HTMLElement;
  const anchor = document.querySelector('[data-entry-id="anchor"]') as HTMLElement;
  const before = document.querySelector('[data-entry-id="before"]') as HTMLElement;
  const sourceLine = anchor.querySelector<HTMLElement>(
    '[data-org-source-line="7"]',
  );

  Object.defineProperties(scroller, {
    clientHeight: { configurable: true, value: 800 },
    scrollTop: {
      configurable: true,
      get: () => scrollTop,
      set: (value: number) => {
        scrollTop = value;
      },
    },
  });
  scroller.getBoundingClientRect = () => rect(0, 800);
  before.getBoundingClientRect = () => rect(firstOffset - scrollTop, firstHeight);
  anchor.getBoundingClientRect = () => rect(anchorOffset - scrollTop, 400);
  if (sourceLine !== null) {
    sourceLine.getBoundingClientRect = () => rect(sourceLineOffset - scrollTop, 24);
  }

  return {
    scroller,
    anchor,
    controls,
    setScrollTop: (value) => {
      scrollTop = value;
    },
    setFirstOffset: (value) => {
      firstOffset = value;
    },
    setFirstHeight: (value) => {
      firstHeight = value;
    },
    setAnchorOffset: (value) => {
      anchorOffset = value;
    },
    setSourceLineOffset: (value) => {
      sourceLineOffset = value;
    },
  };
};

describe('useEntrySwapAnchor', () => {
  beforeEach(() => {
    observers = [];
    vi.stubGlobal(
      'ResizeObserver',
      class extends ResizeObserverStub {
        constructor(callback: ResizeObserverCallback) {
          const record: ObserverRecord = {
            callback,
            observer: null as unknown as ResizeObserver,
            targets: [],
          };
          super(record);
          record.observer = this;
          observers.push(record);
        }
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('preserves reader travel instead of correcting it twice', async () => {
    const harness = renderHarness();

    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });

    // Scrolling upward by 100px decreases scrollTop and moves the row down.
    harness.setScrollTop(900);
    await act(async () => {
      harness.controls.afterSwap?.();
    });

    expect(harness.scroller.scrollTop).toBe(900);
    expect(observers).toHaveLength(1);
    expect(observers[0]?.targets).toEqual([
      document.querySelector('[data-journal-stream]'),
      document.querySelector('[data-entry-id="before"]'),
      document.querySelector('[data-entry-id="anchor"]'),
    ]);
  });

  it('follows layout changes that arrive after React has committed', async () => {
    const harness = renderHarness();

    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });
    harness.setScrollTop(900);
    await act(async () => {
      harness.controls.afterSwap?.();
    });
    expect(harness.scroller.scrollTop).toBe(900);

    /*
     * A long CodeMirror entry can finish measuring well after the commit. The
     * observer must hold the same row at the same screen position each time.
     */
    harness.setAnchorOffset(1736);
    act(() => {
      const observer = observers[0];
      observer?.callback([], observer.observer);
    });
    expect(harness.scroller.scrollTop).toBe(1236);

    harness.setAnchorOffset(1776);
    act(() => {
      const observer = observers[0];
      observer?.callback([], observer.observer);
    });
    expect(harness.scroller.scrollTop).toBe(1276);
  });

  it('anchors the row crossing the reading line, not the next row below it', async () => {
    const harness = renderHarness({
      firstOffset: 1200,
      firstHeight: 400,
      anchorOffset: 1600,
    });

    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });
    await act(async () => {
      harness.controls.afterSwap?.();
    });
    expect(harness.scroller.scrollTop).toBe(1000);

    /*
     * Growing the row under the reading line moves the next row, which the old
     * selection treated as the anchor. The reader must not be shifted merely
     * because that following row moved down.
     */
    harness.setFirstHeight(500);
    harness.setAnchorOffset(1700);
    act(() => {
      const observer = observers[0];
      observer?.callback([], observer.observer);
    });
    expect(harness.scroller.scrollTop).toBe(1000);
  });

  it('keeps the source line under the reader still inside a long entry', async () => {
    const harness = renderHarness({
      anchorOffset: 1400,
      withSourceLine: true,
      sourceLineOffset: 1413,
    });

    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });
    await act(async () => {
      harness.controls.afterSwap?.();
    });
    expect(harness.scroller.scrollTop).toBe(1000);

    /*
     * The row's top stays put while CodeMirror refines the line below it.
     * Anchoring only the row would miss that movement entirely.
     */
    harness.setSourceLineOffset(1453);
    act(() => {
      const observer = observers[0];
      observer?.callback([], observer.observer);
    });
    expect(harness.scroller.scrollTop).toBe(1040);
  });

  it('restores after an embedded editor reports its final geometry', async () => {
    const harness = renderHarness({
      anchorOffset: 1400,
      withSourceLine: true,
      sourceLineOffset: 1413,
    });

    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });
    await act(async () => {
      harness.controls.afterSwap?.();
    });

    /*
     * CodeMirror can measure after the journal's resize observer. Its geometry
     * callback is the last chance to correct the outer column before paint.
     */
    harness.setSourceLineOffset(1453);
    await act(async () => {
      harness.controls.afterLayout?.();
    });

    expect(harness.scroller.scrollTop).toBe(1040);
  });

  it('stays armed for a measurement that arrives after the swap has gone quiet', async () => {
    vi.useFakeTimers();
    const harness = renderHarness({
      anchorOffset: 1400,
      withSourceLine: true,
      sourceLineOffset: 1413,
    });

    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });
    await act(async () => {
      harness.controls.afterSwap?.();
    });
    await vi.advanceTimersByTimeAsync(1_000);

    /*
     * A block can stay off screen while CodeMirror refines an estimate above
     * it, then become real much later. There is no timer after which that
     * correction stops belonging to the reading position.
     */
    harness.setSourceLineOffset(1453);
    act(() => {
      const observer = observers[0];
      observer?.callback([], observer.observer);
    });
    expect(harness.scroller.scrollTop).toBe(1040);
  });

  it('re-selects the reading line for a later swap batch', async () => {
    const harness = renderHarness();

    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });
    await act(async () => {
      harness.controls.afterSwap?.();
    });

    /*
     * The first mark was the bottom row. Continued upward scrolling now puts
     * the first row under the reading line before the next editor swaps.
     */
    harness.setScrollTop(600);
    act(() => {
      harness.controls.beforeSwap?.(harness.anchor);
    });
    await act(async () => {
      harness.controls.afterSwap?.();
    });

    harness.setFirstHeight(400);
    harness.setAnchorOffset(1500);
    act(() => {
      const observer = observers[0];
      observer?.callback([], observer.observer);
    });

    /*
     * Only the first row grew. Reusing the earlier bottom-row mark would now
     * scroll by 100px; the current line's row did not move.
     */
    expect(harness.scroller.scrollTop).toBe(600);
  });
});
