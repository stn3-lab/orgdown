import { useRef, type ReactNode } from 'react';
import { useAutoHideScrollbar } from '@/shared/hooks/use-auto-hide-scrollbar';

interface ContentCardViewportProps {
  /** The page content that scrolls inside the rounded content card. */
  readonly children: ReactNode;
}

/**
 * The content card's scrollport.
 *
 * The card itself is the material and the clipping boundary; its child owns the
 * scrollbar. Nothing is drawn above the content any more: the composer and the
 * page tools are rows of the document, not overlays (`ADR-0269`, `ADR-0276`).
 *
 * The browser's scroll anchoring is off. It exists to hold a reader's place
 * when content above them changes height, and it does that by moving the
 * column after the page has already put it somewhere — which is the journal
 * growing an entry into an editor under a reader parked at the live end
 * (`ADR-0291`). A page that wants a position keeps it itself.
 *
 * @param props - The scrolling page content.
 * @returns The card's scrollport.
 */
const ContentCardViewport = ({ children }: ContentCardViewportProps) => {
  const scroller = useRef<HTMLDivElement | null>(null);
  useAutoHideScrollbar(scroller);

  return (
    <div
      ref={scroller}
      data-main-scroll
      className="h-full min-h-0 overflow-y-auto overscroll-contain rounded-[inherit] pb-14 [overflow-anchor:none] lg:pb-0"
    >
      {children}
    </div>
  );
};

export default ContentCardViewport;
