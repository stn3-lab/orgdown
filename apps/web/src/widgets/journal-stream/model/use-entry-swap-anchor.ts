import { useEffect, useRef } from 'react';
import { useMemoizedFn } from 'ahooks';
import { ENTRY_ID_ATTRIBUTE } from '@/features/quick-capture/model/capture-seed';
import { scrollportOf } from '@/shared/lib/dom/scrollport';

/** The part of the viewport a reader is usually looking at. */
const READING_LINE = 0.42;

/** A movement smaller than this is below what the eye can see. */
const VISIBLE_SHIFT = 0.5;

interface EntrySwapAnchor {
  readonly entryId: string;
  readonly offset: number;
  readonly scrollTop: number;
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
): { readonly entryId: string; readonly offset: number } | null => {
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
      return box.top >= line && box.top < portBottom;
    }) ??
    visible.at(-1) ??
    entries.find((row) => row.getBoundingClientRect().bottom > line) ??
    entries.at(-1);
  const entryId = entry?.getAttribute(ENTRY_ID_ATTRIBUTE);
  if (entry === undefined || entryId === null || entryId === undefined) {
    return null;
  }
  return {
    entryId,
    offset: entry.getBoundingClientRect().top - portTop,
  };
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
 * @param options - The page's rule for when preserving the place applies.
 * @returns A callback an entry calls immediately before changing its surface.
 */
export const useEntrySwapAnchor = ({ enabled }: UseEntrySwapAnchorOptions) => {
  const markRef = useRef<EntrySwapAnchor | null>(null);
  const restoreQueuedRef = useRef(false);
  const mountedRef = useRef(true);
  const settleFramesRef = useRef(0);
  const settleFrameRef = useRef<number | null>(null);

  const restore = useMemoizedFn(() => {
    const mark = markRef.current;
    if (mark === null || !mountedRef.current || !enabled()) {
      return;
    }

    const rows = [
      ...mark.scroller.querySelectorAll<HTMLElement>(`[${ENTRY_ID_ATTRIBUTE}]`),
    ];
    const next = rows.find(
      (row) => row.getAttribute(ENTRY_ID_ATTRIBUTE) === mark.entryId,
    );
    if (next === undefined) {
      markRef.current = null;
      return;
    }

    /*
     * A wheel may have moved the column between the mark and this frame. The
     * reader's travel is expected movement; only the difference between the
     * expected and actual offset belongs to the surface swap.
     */
    const readerTravel = mark.scroller.scrollTop - mark.scrollTop;
    const nextOffset =
      next.getBoundingClientRect().top - mark.scroller.getBoundingClientRect().top;
    const correction = nextOffset - mark.offset + readerTravel;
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
        next.getBoundingClientRect().top - mark.scroller.getBoundingClientRect().top,
      scrollTop: mark.scroller.scrollTop,
    };
  });

  const noteSwap = useMemoizedFn((surface: HTMLElement) => {
    if (!enabled()) {
      return;
    }
    const scroller = scrollportOf(surface);
    if (scroller === null) {
      return;
    }
    if (markRef.current === null) {
      const anchor = anchorAtReadingLine(scroller);
      if (anchor === null) {
        return;
      }
      markRef.current = {
        ...anchor,
        scrollTop: scroller.scrollTop,
        scroller,
      };
      return;
    }
    /*
     * A new swap may arrive while the previous editor is still measuring. Use
     * the same reader anchor, but refresh where it stands right now.
     */
    const current = [
      ...scroller.querySelectorAll<HTMLElement>(`[${ENTRY_ID_ATTRIBUTE}]`),
    ].find((row) => row.getAttribute(ENTRY_ID_ATTRIBUTE) === markRef.current?.entryId);
    if (current !== undefined) {
      markRef.current = {
        ...markRef.current,
        offset:
          current.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
        scrollTop: scroller.scrollTop,
      };
    }
  });

  const afterSwap = useMemoizedFn(() => {
    if (markRef.current === null || restoreQueuedRef.current) {
      return;
    }
    /*
     * This is called by the surface after React's layout effects. A microtask
     * therefore runs after every surface in the commit has changed, while the
     * browser still has not painted. Restoring in requestAnimationFrame is too
     * early when React defers the commit past that frame.
     */
    restoreQueuedRef.current = true;
    queueMicrotask(() => {
      restoreQueuedRef.current = false;
      restore();
    });
    settleFramesRef.current = 3;
    if (settleFrameRef.current !== null) {
      return;
    }
    const settle = (): void => {
      settleFrameRef.current = null;
      if (!mountedRef.current) {
        return;
      }
      restore();
      settleFramesRef.current -= 1;
      if (settleFramesRef.current > 0) {
        settleFrameRef.current = requestAnimationFrame(settle);
      } else {
        markRef.current = null;
      }
    };
    settleFrameRef.current = requestAnimationFrame(settle);
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      markRef.current = null;
      restoreQueuedRef.current = false;
      settleFramesRef.current = 0;
      if (settleFrameRef.current !== null) {
        cancelAnimationFrame(settleFrameRef.current);
      }
    };
  }, []);

  return { beforeSwap: noteSwap, afterSwap };
};
