import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  LANE_HEIGHT,
  PREVIEW_ENTRIES,
  activeTickAt,
  buildRuler,
  lanesFor,
  type RulerEntry,
  type RulerTick,
} from '../model/timeline-ruler';
import { tickMagnification } from '@/shared/lib/ruler/dock-scale';

interface TimelineRulerProps {
  /** The entries the page has loaded, in the page's own order. */
  readonly entries: readonly RulerEntry[];
  /** The day being read, in words, for the preview's date line. */
  readonly dayLabelOf: (day: string) => string;
}

/** The flattest the ruler is squeezed; below this the graduations would smear. */
const MIN_SQUEEZE = 0.4;

/** How far a graduation reaches, by how big a unit it marks. */
const TICK_WIDTH: Readonly<Record<RulerTick['rank'], number>> = {
  minor: 10,
  month: 18,
  year: 26,
};

/**
 * How thick a graduation is drawn, and how thick an empty day is.
 *
 * Thickness is the second thing after colour that says "something was written
 * here": a written day is a line, an empty one is a mark on the scale.
 */
const TICK_HEIGHT = 3;
const EMPTY_TICK_HEIGHT = 1;

/**
 * Finds the timeline's scrolling ancestor.
 *
 * The app shell puts the scrollport inside the rounded content card. The `main`
 * fallback keeps the ruler usable in isolated stories and older test fixtures.
 *
 * @param element - An element inside the timeline.
 * @returns The scrolling content viewport, if one exists.
 */
const scrollportOf = (element: Element | null): HTMLElement | null =>
  element?.closest<HTMLElement>('[data-main-scroll]') ??
  element?.closest<HTMLElement>('main') ??
  null;

/**
 * The timeline's ruler, pinned to the window's left edge.
 *
 * Time drawn as a scale (`ADR-0034`): evenly spaced graduations, months and years
 * marked longer, and the days something was written on drawn in their own
 * colour. The reader's own place is the graduation a size larger, and pointing at
 * one magnifies it and its neighbours the way a dock does — which is what makes a
 * column of two-pixel lines something a hand can aim at — with the records of
 * those days beside it.
 *
 * It is **pinned twice over**. The ruler answers "where am I in time" about the
 * window, so it sits a fixed distance from the window's top edge, centred on the
 * window's middle, and stays there while the stream scrolls behind it. And the
 * graduations themselves do not move: each one lives in a lane of its own and the
 * magnification is a transform inside that lane, so pointing at a tick never
 * slides it, or its neighbours, out from under the pointer. Because a rail
 * outside the flow is no longer in the page's scroll chain, the wheel over it is
 * handed to the column by hand — the wheel over the ruler still scrolls the
 * stream, which is the point of pinning it.
 *
 * @param props - Component props.
 * @returns The rendered ruler.
 */
const TimelineRuler = ({ entries, dayLabelOf }: TimelineRulerProps) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [squeeze, setSqueeze] = useState(1);
  /*
   * How many graduations there is room for is a fact about the window, so it is
   * read from the window and kept current: resizing the window re-grains the
   * scale rather than squeezing it, which is what keeps the spacing even.
   */
  const [lanes, setLanes] = useState(() => lanesFor(window.innerHeight));
  const [left, setLeft] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ readonly tick: RulerTick; readonly top: number } | null>(
    null,
  );
  const railRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLElement>(null);

  const ticks = useMemo(() => buildRuler(entries, { lanes }), [entries, lanes]);

  /**
   * Where the graduations sit in the rail, in the rail's own coordinates.
   *
   * Measured rather than read from `offsetTop`: the board is scaled to fit, so an
   * offset inside the transformed board is not a position on the screen.
   */
  const topOf = (tick: HTMLElement): number => {
    const rail = railRef.current;
    return rail === null ? 0 : tick.getBoundingClientRect().top - rail.getBoundingClientRect().top;
  };

  /*
   * The reader's place follows the scrollport, not the window: the shell scrolls
   * its content column (`Layout`), so a listener on `window` would never fire.
   */
  useEffect(() => {
    const rail = railRef.current;
    const scroller = scrollportOf(rail);
    const target: HTMLElement | Window = scroller ?? window;

    const read = (): void => {
      const top = scroller === null ? 0 : scroller.getBoundingClientRect().top;
      const positions = ticks.flatMap((tick) => {
        const node =
          tick.anchorId === null ? null : document.querySelector(`[data-entry-id="${tick.anchorId}"]`);
        return node === null ? [] : [{ key: tick.key, top: node.getBoundingClientRect().top - top }];
      });
      // The line is measured against the scrollport, not a constant: a tall
      // window has more room above the text than a short one.
      const readingLine = Math.max(80, Math.round((scroller?.clientHeight ?? 800) * 0.4));
      setActiveId(activeTickAt(positions, readingLine));
    };

    target.addEventListener('scroll', read, { passive: true });
    read();
    return () => target.removeEventListener('scroll', read);
  }, [ticks]);

  /*
   * How many lanes there is room for, and how far the board has to be squeezed
   * when even a sampled ruler does not fit — the floor keeps a squeeze from
   * turning the scale into a smear of pixels.
   */
  useLayoutEffect(() => {
    const rail = railRef.current;
    const board = boardRef.current;
    if (rail === null || board === null) {
      return;
    }
    const available = rail.clientHeight;
    const natural = board.scrollHeight;
    setSqueeze(natural <= available ? 1 : Math.max(MIN_SQUEEZE, available / natural));
  }, [ticks]);

  /* The ruler re-grains when the window does, rather than being squeezed into a smear. */
  useEffect(() => {
    const onResize = (): void => setLanes(lanesFor(window.innerHeight));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  /*
   * The rail is pinned to the window, so `left` is the one thing the page still
   * decides: the ruler is drawn where its column put it, measured rather than
   * guessed so it travels with the shell when the window changes size. This runs
   * on every change of the ticks rather than once, because the rail is not in the
   * document until the timeline has something to show.
   */
  useLayoutEffect(() => {
    const measure = (): void => {
      const frame = frameRef.current;
      if (frame !== null) {
        setLeft(frame.getBoundingClientRect().left);
      }
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [ticks]);

  /*
   * The wheel, handed to the column by hand: a rail drawn outside the flow is no
   * longer in the page's scroll chain, so the browser has nothing to scroll when
   * the pointer is over it. A native listener rather than a React handler, because
   * the event has to be cancelled to keep the browser from scrolling anything
   * else (React's own wheel handlers are passive).
   */
  useEffect(() => {
    const rail = railRef.current;
    if (rail === null) {
      return;
    }

    const onWheel = (event: WheelEvent): void => {
      const scroller = scrollportOf(rail);
      if (scroller === null) {
        return;
      }
      event.preventDefault();
      // Line-mode wheels (some mice and Safari) report lines, not pixels.
      const step = event.deltaMode === 1 ? 16 : 1;
      scroller.scrollTop += event.deltaY * step;
    };

    rail.addEventListener('wheel', onWheel, { passive: false });
    return () => rail.removeEventListener('wheel', onWheel);
  }, [ticks]);

  if (ticks.length === 0) {
    return null;
  }

  return (
    <>
      {/*
        The frame is the column the ruler reserves. The ruler itself is drawn
        outside the flow and pinned to the window, because sticky was not enough:
        a page can be scrolled past the end of its content, and the padding under
        the stream dragged the rail up with it — 32px, measured on the demo
        dataset.
      */}
      <div ref={frameRef} aria-hidden="true" className="hidden w-16 shrink-0 lg:block" />
      <div
        ref={railRef}
        style={{ left: left ?? 0 }}
        className="fixed top-24 z-20 hidden h-[calc(100vh-12rem)] w-16 justify-center lg:flex"
        onMouseLeave={() => {
          setHovered(null);
          setPreview(null);
        }}
      >
        {/*
          The graduations are clipped by this wrapper, not by the rail: a preview
          that opens beside a tick is outside the rail's width, and clipping at
          the rail would cut off the very thing the pointer asked for.
        */}
        <div className="flex h-full w-full items-center overflow-hidden">
          <nav
            ref={boardRef}
            aria-label="时间标尺"
            className="flex w-full flex-col items-end justify-center py-2"
            style={{ transform: `scaleY(${squeeze})` }}
          >
            {ticks.map((tick, index) => {
              const isActive = tick.key === activeId;
              const hasRecords = tick.count > 0;
              return (
                <button
                  key={tick.key}
                  type="button"
                  disabled={!hasRecords}
                  aria-label={
                    hasRecords
                      ? `${dayLabelOf(tick.day)}，${tick.count} 条记录`
                      : `${dayLabelOf(tick.day)}，没有记录`
                  }
                  aria-current={isActive ? 'true' : undefined}
                  onMouseEnter={(event) => {
                    setHovered(index);
                    setPreview({ tick, top: topOf(event.currentTarget) });
                  }}
                  onFocus={(event) => {
                    setHovered(index);
                    setPreview({ tick, top: topOf(event.currentTarget) });
                  }}
                  onBlur={() => setHovered(null)}
                  onClick={() => {
                    if (tick.anchorId !== null) {
                      document
                        .querySelector(`[data-entry-id="${tick.anchorId}"]`)
                        ?.scrollIntoView?.({ block: 'center' });
                    }
                  }}
                  /*
                   * The lane: full width, one height for every graduation, so a
                   * target is seven pixels tall rather than the one or two the
                   * line is drawn at.
                   */
                  style={{ height: LANE_HEIGHT }}
                  className={`flex w-full shrink-0 items-center justify-end ${
                    hasRecords ? '' : 'cursor-default'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    /*
                     * The graduation: as long as the unit it marks, grown by a
                     * transform so the lane never changes size. The origin is the
                     * right edge, where the rail is, so a tick grows out of the
                     * side nearest the text it belongs to — the way a dock icon
                     * grows out of the screen edge.
                     */
                    style={{
                      width: TICK_WIDTH[tick.rank],
                      height: hasRecords ? TICK_HEIGHT : EMPTY_TICK_HEIGHT,
                      transform: `scale(${tickMagnification(index, hovered, isActive)})`,
                      transformOrigin: 'right center',
                    }}
                    className={`block rounded-full transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                      isActive
                        ? 'bg-text-primary'
                        : hasRecords
                          ? 'bg-accents-amber'
                          : 'bg-text-disabled/50'
                    }`}
                  />
                </button>
              );
            })}
          </nav>
        </div>

        {/*
          The preview carries what a graduation cannot: which day, what was
          written in it, and the first lines — the same shape as the stream beside
          it, in miniature.
        */}
        {preview !== null && (
          <div
            role="tooltip"
            className="pointer-events-none absolute left-16 z-40 w-72 rounded-card border border-border-default bg-bg-subtle px-3 py-2 shadow-overlay"
            style={{ top: Math.max(0, preview.top - 12) }}
          >
            <p className="text-label text-text-disabled">
              {dayLabelOf(preview.tick.day)}
              {preview.tick.endDay === preview.tick.day
                ? ''
                : ` – ${dayLabelOf(preview.tick.endDay)}`}
              {preview.tick.rank !== 'minor' && (
                <span className="ml-1 text-accents-amber">
                  {preview.tick.rank === 'year' ? '· 年' : '· 月'}
                </span>
              )}
            </p>
            {preview.tick.count === 0 ? (
              <p className="mt-0.5 text-small text-text-secondary">这天没有记录</p>
            ) : (
              <>
                <p className="mt-0.5 text-small font-medium text-text-primary">
                  {preview.tick.count} 条记录
                </p>
                <ul className="mt-1 space-y-0.5">
                  {preview.tick.entries.slice(0, PREVIEW_ENTRIES).map((entry) => (
                    <li key={entry.id} className="flex gap-2 text-label text-text-secondary">
                      <span className="shrink-0 tabular-nums text-text-disabled">{entry.time}</span>
                      <span className="truncate text-text-primary">{entry.headline}</span>
                    </li>
                  ))}
                </ul>
                {preview.tick.count > PREVIEW_ENTRIES && (
                  <p className="mt-0.5 text-label text-text-disabled">
                    还有 {preview.tick.count - PREVIEW_ENTRIES} 条
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
};

export default TimelineRuler;
