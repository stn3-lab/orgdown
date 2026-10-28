import { useRef, useState, type ReactNode } from 'react';
import { useAutoHideScrollbar } from '@/shared/hooks/use-auto-hide-scrollbar';
import { ContentCardOverlayContext } from './content-card-overlay-context';

interface ContentCardViewportProps {
  /** The page content that scrolls inside the rounded content card. */
  readonly children: ReactNode;
}

/**
 * Splits the content card into its scrollport and a stationary overlay layer.
 *
 * The card itself is the material and clipping boundary. Its child owns the
 * scrollbar, so controls that belong to the card rather than the document can
 * live in the sibling overlay without moving with the content.
 *
 * @param props - The scrolling page content.
 * @returns The card's scrollport and overlay target.
 */
const ContentCardViewport = ({ children }: ContentCardViewportProps) => {
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  useAutoHideScrollbar(scroller);

  return (
    <ContentCardOverlayContext.Provider value={overlay}>
      <div
        ref={scroller}
        data-main-scroll
        className="h-full min-h-0 overflow-y-auto overscroll-contain rounded-[inherit] pb-14 lg:pb-0"
      >
        {children}
      </div>
      <div
        ref={setOverlay}
        data-content-card-overlay
        className="pointer-events-none absolute inset-0 z-30 rounded-[inherit]"
      />
    </ContentCardOverlayContext.Provider>
  );
};

export default ContentCardViewport;
