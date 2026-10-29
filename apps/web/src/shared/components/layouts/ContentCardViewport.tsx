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
      className="h-full min-h-0 overflow-y-auto overscroll-contain rounded-[inherit] pb-14 lg:pb-0"
    >
      {children}
    </div>
  );
};

export default ContentCardViewport;
