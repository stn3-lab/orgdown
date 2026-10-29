import { useEffect, type RefObject } from 'react';

/**
 * How long the thumb stays visible after the last scroll event.
 *
 * Long enough to be read: the thumb only exists while moving, so a fade that
 * ends before the eye arrives is the same as no scrollbar at all (`ADR-0271`).
 */
export const SCROLLBAR_FADE_MS = 1200;

/**
 * Shows a scrollport's thumb only while it is actually scrolling.
 *
 * A permanent thumb plus a visible track is a control surface living in the
 * reading column. The stylesheet hides the thumb by default and paints it only
 * under `[data-scrolling="true"]`; this hook owns that attribute. Hover is
 * deliberately not the trigger — the pointer rests over a column most of the
 * time, so a hover-revealed thumb would never be hidden.
 *
 * The attribute is removed on unmount so a reused node never starts visible.
 *
 * @param ref - The element that owns the scrollbar.
 */
export const useAutoHideScrollbar = (ref: RefObject<HTMLElement | null>): void => {
  useEffect(() => {
    const element = ref.current;
    if (element === null) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    const handleScroll = (): void => {
      element.dataset.scrolling = 'true';
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        delete element.dataset.scrolling;
        timer = undefined;
      }, SCROLLBAR_FADE_MS);
    };

    element.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      element.removeEventListener('scroll', handleScroll);
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      delete element.dataset.scrolling;
    };
  }, [ref]);
};
