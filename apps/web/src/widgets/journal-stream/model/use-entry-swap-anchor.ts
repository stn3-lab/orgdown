import { useEffect, useRef } from 'react';
import { useMemoizedFn } from 'ahooks';
import { ENTRY_ID_ATTRIBUTE } from '@/features/quick-capture/model/capture-seed';
import { scrollportOf } from '@/shared/lib/dom/scrollport';

/** The part of the viewport a reader is usually looking at. */
const READING_LINE = 0.42;

/** A movement smaller than this is below what the eye can see. */
const VISIBLE_SHIFT = 0.5;

/** Frames used only where ResizeObserver is unavailable. */
const FALLBACK_SETTLE_FRAMES = 12;

interface JournalAnchorDebugWindow extends Window {
  __orgdownJournalAnchorDebug?: boolean;
  __orgdownJournalAnchorRecords?: unknown[];
}

/**
 * Records a temporary timing sample when the native probe enables tracing.
 *
 * @param event - Step in the anchor lifecycle.
 * @param detail - Measurements captured at that step.
 */
const traceJournalAnchor = (
  event: string,
  detail: Readonly<Record<string, unknown>> = {},
): void => {
  const ownerWindow = globalThis.window as JournalAnchorDebugWindow | undefined;
  if (ownerWindow?.__orgdownJournalAnchorDebug !== true) {
    return;
  }
  ownerWindow.__orgdownJournalAnchorRecords ??= [];
  ownerWindow.__orgdownJournalAnchorRecords.push({
    event,
    time: performance.now(),
    ...detail,
  });
};

interface EntrySwapAnchor {
  readonly entryId: string;
  /**
   * The source line under the reader's line, when the entry draws one.
   *
   * A long entry can stay in place at its outer edge while CodeMirror revises
   * the estimated heights of lines inside it. Anchoring the entry's top alone
   * then leaves the sentence under the reader moving. The same source-line id
   * is written by both the reading and editing surfaces, so this is the
   * innermost stable thing a swap can preserve.
   */
  readonly sourceLine: number | null;
  readonly offset: number;
  readonly scrollTop: number;
  /**
   * The stream height when the mark was taken.
   *
   * A scroll event can arrive after layout has already changed but before the
   * `ResizeObserver` callback. Re-reading the line then would mistake the new
   * layout for the reader's position and erase the evidence needed to correct
   * it. Keeping the old stream height makes that refresh wait for the observer.
   */
  readonly scrollHeight: number;
  readonly scroller: HTMLElement;
}

interface UseEntrySwapAnchorOptions {
  /**
   * Whether a layout change should preserve the reader's place.
   *
   * The page answers this rather than the hook: at the live end, a growing
   * stream belongs at the bottom, not under an arbitrary reading anchor.
   */
  readonly enabled: () => boolean;
}

/**
 * Finds the record crossing the reader's line.
 *
 * A long record can cross the line while starting well above it. Using that
 * record's top is still stable because the line stays at the same offset in the
 * viewport; measuring its centre instead would make the correction depend on
 * the record's changing height.
 *
 * @param scroller - The journal's scrolling column.
 * @returns The visible entry and its screen offset, when there is one.
 */
const anchorAtReadingLine = (
  scroller: HTMLElement,
): {
  readonly entryId: string;
  readonly sourceLine: number | null;
  readonly offset: number;
} | null => {
  const portTop = scroller.getBoundingClientRect().top;
  const portBottom = portTop + scroller.clientHeight;
  const line = portTop + scroller.clientHeight * READING_LINE;
  const entries = [
    ...scroller.querySelectorAll<HTMLElement>(`[${ENTRY_ID_ATTRIBUTE}]`),
  ];
  const visible = entries.filter((row) => {
    const box = row.getBoundingClientRect();
    return box.bottom > portTop && box.top < portBottom;
  });
  const entry =
    entries.find((row) => {
      const box = row.getBoundingClientRect();
      return box.top <= line && box.bottom > line;
    }) ??
    entries.find((row) => {
      const box = row.getBoundingClientRect();
      return box.top >= line && box.top < portBottom;
    }) ??
    visible.at(-1) ??
    entries.find((row) => row.getBoundingClientRect().bottom > line) ??
    entries.at(-1);
  const entryId = entry?.getAttribute(ENTRY_ID_ATTRIBUTE);
  if (entry === undefined || entryId === null || entryId === undefined) {
    return null;
  }
  const sourceLine = sourceLineAt(entry, line);
  const anchor =
    sourceLine === null
      ? null
      : entry.querySelector<HTMLElement>(
          `[data-org-source-line="${String(sourceLine)}"]`,
        );
  return {
    entryId,
    sourceLine,
    offset: (anchor ?? entry).getBoundingClientRect().top - portTop,
  };
};

/**
 * Finds the source line crossing a viewport coordinate inside one entry.
 *
 * Both surfaces carry the same zero-based source-line id. The reading surface
 * draws every line; the editor labels its native lines in the same way. A
 * block that does not expose a line of its own falls back to the entry.
 *
 * @param entry - The entry crossing the reader's line.
 * @param line - The reading line in viewport coordinates.
 * @returns The source line id, or `null` when the entry has no finer anchor.
 */
const sourceLineAt = (entry: HTMLElement, line: number): number | null => {
  const lines = [
    ...entry.querySelectorAll<HTMLElement>('[data-org-source-line]'),
  ];
  const under = lines.find((candidate) => {
    const box = candidate.getBoundingClientRect();
    return box.top <= line && box.bottom > line;
  });
  const nearest =
    under ??
    lines.find((candidate) => candidate.getBoundingClientRect().top >= line);
  const value = nearest?.getAttribute('data-org-source-line');
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * Finds the node a mark should keep still.
 *
 * @param row - The entry's current row.
 * @param sourceLine - The source line recorded before the swap.
 * @returns The source line when it is still rendered, otherwise the row.
 */
const anchorNodeIn = (
  row: HTMLElement,
  sourceLine: number | null,
): HTMLElement => {
  if (sourceLine === null) {
    return row;
  }
  return (
    row.querySelector<HTMLElement>(
      `[data-org-source-line="${String(sourceLine)}"]`,
    ) ?? row
  );
};

/**
 * Keeps one record stationary while journal entries trade readings for editors.
 *
 * Each swap can change an entry's height by a few pixels. Correcting the row
 * that swapped is not enough: when it is above the viewport, every record below
 * it moves. This hook marks the record at the reader's line before the first
 * swap in a frame, then restores that record after React has committed all of
 * the frame's swaps. Reader scroll during the same frame is preserved.
 *
 * The mark stays armed while the reader is away from the live end. CodeMirror
 * can refine the height of a block long after the surface swap that exposed it,
 * and media or fonts can arrive later still. A scroll refreshes the mark to the
 * line under the reader, so each of those changes is corrected against the
 * sentence the reader is actually looking at.
 *
 * @param options - The page's rule for when preserving the place applies.
 * @returns A callback an entry calls immediately before changing its surface.
 */
export const useEntrySwapAnchor = ({ enabled }: UseEntrySwapAnchorOptions) => {
  const markRef = useRef<EntrySwapAnchor | null>(null);
  const restoreQueuedRef = useRef(false);
  const mountedRef = useRef(true);
  const layoutObserverRef = useRef<ResizeObserver | null>(null);
  const watchedScrollerRef = useRef<HTMLElement | null>(null);
  const refreshFrameRef = useRef<number | null>(null);
  const fallbackFramesRef = useRef(0);
  const fallbackFrameRef = useRef<number | null>(null);

  /**
   * Re-reads the line under the reader without moving the column.
   *
   * A mark pinned to the line from the last surface swap becomes stale as the
   * reader travels through a long entry. CodeMirror can refine an internal line
   * estimate much later, so the anchor must describe where the reader is now
   * before that next layout change arrives.
   */
  const refreshMark = useMemoizedFn(() => {
    const mark = markRef.current;
    if (mark === null || !mountedRef.current) {
      traceJournalAnchor('refreshMark:missing', {
        hasMark: mark !== null,
        mounted: mountedRef.current,
      });
      return;
    }
    if (!enabled()) {
      clearMark();
      return;
    }
    if (
      Math.abs(mark.scroller.scrollHeight - mark.scrollHeight) >= VISIBLE_SHIFT
    ) {
      traceJournalAnchor('refreshMark:wait-for-observer', {
        scrollTop: mark.scroller.scrollTop,
        scrollHeight: mark.scroller.scrollHeight,
        mark,
      });
      return;
    }
    const next = anchorAtReadingLine(mark.scroller);
    if (next === null) {
      return;
    }
    /*
     * Reading a rectangle can flush a layout that was still dirty. Re-check
     * after the walk so a resize which became visible during that read is left
     * for the ResizeObserver, whose old mark still describes the pre-change
     * position.
     */
    if (
      Math.abs(mark.scroller.scrollHeight - mark.scrollHeight) >= VISIBLE_SHIFT
    ) {
      traceJournalAnchor('refreshMark:changed-during-read', {
        scrollTop: mark.scroller.scrollTop,
        scrollHeight: mark.scroller.scrollHeight,
        mark,
      });
      return;
    }
    traceJournalAnchor('refreshMark:commit', {
      next,
      previous: mark,
      scrollTop: mark.scroller.scrollTop,
      scrollHeight: mark.scroller.scrollHeight,
    });
    markRef.current = {
      ...next,
      scrollTop: mark.scroller.scrollTop,
      scrollHeight: mark.scroller.scrollHeight,
      scroller: mark.scroller,
    };
  });

  /**
   * Refreshes at most once per frame while a wheel, drag or key moves the page.
   *
   * Reading the DOM for every scroll event would put a full row and source-line
   * walk in the middle of the gesture. One read after the scroll has committed
   * is enough to describe the line the next layout change should preserve.
   */
  const handleReaderScroll = useMemoizedFn(() => {
    traceJournalAnchor('scroll', {
      mark: markRef.current,
      scroller:
        markRef.current === null
          ? null
          : {
              scrollTop: markRef.current.scroller.scrollTop,
              scrollHeight: markRef.current.scroller.scrollHeight,
            },
    });
    if (!enabled()) {
      clearMark();
      return;
    }
    if (refreshFrameRef.current !== null || !mountedRef.current) {
      return;
    }
    refreshFrameRef.current = requestAnimationFrame(() => {
      refreshFrameRef.current = null;
      traceJournalAnchor('scroll:raf', {
        mark: markRef.current,
      });
      refreshMark();
    });
  });

  const stopWatchingLayout = useMemoizedFn(() => {
    layoutObserverRef.current?.disconnect();
    layoutObserverRef.current = null;
    watchedScrollerRef.current?.removeEventListener(
      'scroll',
      handleReaderScroll,
    );
    watchedScrollerRef.current = null;
    if (refreshFrameRef.current !== null) {
      cancelAnimationFrame(refreshFrameRef.current);
      refreshFrameRef.current = null;
    }
    fallbackFramesRef.current = 0;
    if (fallbackFrameRef.current !== null) {
      cancelAnimationFrame(fallbackFrameRef.current);
      fallbackFrameRef.current = null;
    }
  });

  const clearMark = useMemoizedFn(() => {
    stopWatchingLayout();
    markRef.current = null;
  });

  const restore = useMemoizedFn(() => {
    const mark = markRef.current;
    if (mark === null || !mountedRef.current || !enabled()) {
      if (!enabled()) {
        clearMark();
      }
      return;
    }
    traceJournalAnchor('restore:start', {
      mark,
      scrollTop: mark.scroller.scrollTop,
      scrollHeight: mark.scroller.scrollHeight,
    });

    const rows = [
      ...mark.scroller.querySelectorAll<HTMLElement>(`[${ENTRY_ID_ATTRIBUTE}]`),
    ];
    const next = rows.find(
      (row) => row.getAttribute(ENTRY_ID_ATTRIBUTE) === mark.entryId,
    );
    if (next === undefined) {
      clearMark();
      return;
    }

    /*
     * A wheel may have moved the column between the mark and this frame. The
     * reader's travel is expected movement; only the difference between the
     * expected and actual offset belongs to the surface swap.
     */
    const readerTravel = mark.scroller.scrollTop - mark.scrollTop;
    const anchor = anchorNodeIn(next, mark.sourceLine);
    const nextOffset =
      anchor.getBoundingClientRect().top - mark.scroller.getBoundingClientRect().top;
    const correction = nextOffset - mark.offset + readerTravel;
    traceJournalAnchor('restore:measure', {
      anchorId: next.getAttribute(ENTRY_ID_ATTRIBUTE),
      anchorSourceLine: anchor.getAttribute('data-org-source-line'),
      readerTravel,
      nextOffset,
      correction,
    });
    if (Math.abs(correction) >= VISIBLE_SHIFT) {
      mark.scroller.scrollTop += correction;
    }
    /*
     * Keep the mark alive across CodeMirror's own first measurements. Each
     * pass re-baselines from the corrected position, so a later height change
     * is corrected once rather than applying the first correction twice.
     */
    markRef.current = {
      ...mark,
      offset:
        anchor.getBoundingClientRect().top -
        mark.scroller.getBoundingClientRect().top,
      scrollTop: mark.scroller.scrollTop,
      scrollHeight: mark.scroller.scrollHeight,
    };
    traceJournalAnchor('restore:end', {
      mark: markRef.current,
      scrollTop: mark.scroller.scrollTop,
      scrollHeight: mark.scroller.scrollHeight,
    });
  });

  const watchLayout = useMemoizedFn((mark: EntrySwapAnchor): void => {
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    let observer = layoutObserverRef.current;
    if (observer === null) {
      observer = new ResizeObserver(() => {
        traceJournalAnchor('resize-observer:start', {
          mark: markRef.current,
          scrollTop: markRef.current?.scroller.scrollTop ?? null,
          scrollHeight: markRef.current?.scroller.scrollHeight ?? null,
        });
        if (markRef.current === null || !mountedRef.current) {
          return;
        }
        if (!enabled()) {
          clearMark();
          return;
        }
        /*
         * ResizeObserver runs after layout and before paint. Correcting here
         * prevents a late CodeMirror measurement from ever becoming a visible
         * frame of movement.
         */
        restore();
        if (markRef.current !== null) {
          refreshMark();
        }
        traceJournalAnchor('resize-observer:end', {
          mark: markRef.current,
          scrollTop: markRef.current?.scroller.scrollTop ?? null,
          scrollHeight: markRef.current?.scroller.scrollHeight ?? null,
        });
      });
      layoutObserverRef.current = observer;
    }
    if (watchedScrollerRef.current !== mark.scroller) {
      watchedScrollerRef.current?.removeEventListener(
        'scroll',
        handleReaderScroll,
      );
      mark.scroller.addEventListener('scroll', handleReaderScroll, {
        passive: true,
      });
      watchedScrollerRef.current = mark.scroller;
    }
    observer.disconnect();
    /*
     * Observe the whole stream as well as each row. The stream catches changes
     * in non-entry structure; per-row observations catch two simultaneous
     * swaps whose height changes cancel in the stream's total height but still
     * move a row below them.
     */
    const scope =
      mark.scroller.querySelector<HTMLElement>('[data-journal-stream]') ??
      mark.scroller.firstElementChild ??
      mark.scroller;
    observer.observe(scope);
    for (const row of mark.scroller.querySelectorAll<HTMLElement>(
      `[${ENTRY_ID_ATTRIBUTE}]`,
    )) {
      observer.observe(row);
    }
  });

  /**
   * Coalesces every correction requested in the current task into one microtask.
   *
   * A surface swap and CodeMirror's geometry update can arrive in the same
   * frame. Restoring once after both of them preserves the reader's place and
   * leaves the browser enough time to paint the corrected position.
   */
  const queueRestore = useMemoizedFn((source: string) => {
    traceJournalAnchor('queue-restore:call', {
      source,
      queued: restoreQueuedRef.current,
      mark: markRef.current,
    });
    if (markRef.current === null || restoreQueuedRef.current) {
      return;
    }
    restoreQueuedRef.current = true;
    queueMicrotask(() => {
      restoreQueuedRef.current = false;
      traceJournalAnchor('queue-restore:microtask', {
        source,
        mark: markRef.current,
        scrollTop: markRef.current?.scroller.scrollTop ?? null,
        scrollHeight: markRef.current?.scroller.scrollHeight ?? null,
      });
      restore();
    });
  });

  const noteSwap = useMemoizedFn((surface: HTMLElement) => {
    traceJournalAnchor('before-swap', {
      mark: markRef.current,
      scrollTop: markRef.current?.scroller.scrollTop ?? null,
      scrollHeight: markRef.current?.scroller.scrollHeight ?? null,
    });
    if (!enabled()) {
      return;
    }
    const scroller = scrollportOf(surface);
    if (scroller === null) {
      return;
    }
    if (markRef.current === null || markRef.current.scroller !== scroller) {
      const anchor = anchorAtReadingLine(scroller);
      if (anchor === null) {
        return;
      }
      markRef.current = {
        ...anchor,
        scrollTop: scroller.scrollTop,
        scrollHeight: scroller.scrollHeight,
        scroller,
      };
      watchLayout(markRef.current);
      return;
    }
    /*
     * Re-baseline against the reader's line immediately before the commit. The
     * observer stays armed afterwards, because a long CodeMirror entry can
     * refine its internal line estimates long after this swap has settled.
     */
    refreshMark();
    watchLayout(markRef.current);
  });

  const afterSwap = useMemoizedFn(() => {
    if (markRef.current === null) {
      return;
    }
    /*
     * This is called by the surface after React's layout effects. A microtask
     * therefore runs after every surface in the commit has changed, while the
     * browser still has not painted.
     */
    traceJournalAnchor('after-swap', {
      mark: markRef.current,
      scrollTop: markRef.current.scroller.scrollTop,
      scrollHeight: markRef.current.scroller.scrollHeight,
    });
    queueRestore('after-swap');
    if (layoutObserverRef.current !== null) {
      return;
    }
    /*
     * Old WebViews and test environments may not expose ResizeObserver. Keep
     * the previous frame-based convergence as a fallback rather than losing
     * the anchor entirely.
     */
    fallbackFramesRef.current = FALLBACK_SETTLE_FRAMES;
    if (fallbackFrameRef.current !== null) {
      return;
    }
    const settle = (): void => {
      fallbackFrameRef.current = null;
      if (!mountedRef.current) {
        return;
      }
      restore();
      fallbackFramesRef.current -= 1;
      if (fallbackFramesRef.current > 0) {
        fallbackFrameRef.current = requestAnimationFrame(settle);
      } else {
        clearMark();
      }
    };
    fallbackFrameRef.current = requestAnimationFrame(settle);
  });

  /**
   * Restores after CodeMirror has finished measuring an embedded editor.
   *
   * CodeMirror can measure in an animation frame after the journal's resize
   * observer. At this point it has already applied any scroll correction of its
   * own, so the journal can put the reading line back before the frame paints.
   */
  const afterLayout = useMemoizedFn(() => {
    traceJournalAnchor('after-layout', {
      mark: markRef.current,
      scrollTop: markRef.current?.scroller.scrollTop ?? null,
      scrollHeight: markRef.current?.scroller.scrollHeight ?? null,
    });
    queueRestore('after-layout');
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      restoreQueuedRef.current = false;
      clearMark();
    };
  }, [clearMark]);

  return { beforeSwap: noteSwap, afterSwap, afterLayout };
};
