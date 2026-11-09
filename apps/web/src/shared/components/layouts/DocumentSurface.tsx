import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { PageContentColumn, PageShell } from './PageFrame';

interface DocumentSurfaceProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> {
  /**
   * The document's name, and whatever is edited beside it.
   *
   * The name is the document's identity, so it is edited where it is read
   * rather than in a dialog (`ADR-0142`).
   */
  readonly title: ReactNode;
  /** Facts about the document, under its name — counts, dates, status. */
  readonly meta?: ReactNode;
  /**
   * Optional view controls for a document surface.
   *
   * Passed in rather than built here because the surface must not know which
   * controls a page has.
   */
  readonly views?: ReactNode;
  /** The document's controls, at the end of the toolbar. */
  readonly actions?: ReactNode;
  /** Said above the toolbar while something is about to happen to the document. */
  readonly banner?: ReactNode;
  /**
   * How the body is drawn: on the reading measure, or across the whole card.
   *
   * A full-width reading can claim the card; ordinary text keeps its measure
   * however wide the window is.
   */
  readonly width?: 'measure' | 'wide';
  /** The second column beside the reading column (`ADR-0283`). */
  readonly margin?: ReactNode;
  /** Reports whether the margin fits beside the reading measure. */
  readonly onMarginVisibilityChange?: ((visible: boolean) => void) | undefined;
  /** The document itself. */
  readonly children: ReactNode;
}

/**
 * One document, whatever it is being read as (`ADR-0285`).
 *
 * The body and its evidence share one surface: the same content-owned identity,
 * the same reading edge, and the same place for the material beside it.
 *
 * The identity is content, not chrome: it scrolls with the document and shares
 * the reading rail with the writing. The document's margin stays beside that
 * column inside the same card, where annotations remain one reading surface
 * without claiming a second part of the page.
 *
 * @param props - Component props.
 * @returns The rendered document surface.
 */
const DocumentSurface = ({
  title,
  meta,
  views,
  actions,
  banner,
  width = 'measure',
  margin,
  onMarginVisibilityChange,
  children,
  className = '',
  ...rest
}: DocumentSurfaceProps) => {
  const hasMargin = margin !== undefined && margin !== null;
  const layoutRef = useRef<HTMLDivElement>(null);
  const [marginFits, setMarginFits] = useState(true);
  const showMargin = hasMargin && marginFits;
  useLayoutEffect(() => {
    if (!hasMargin) {
      setMarginFits(true);
      return;
    }
    const layout = layoutRef.current;
    if (layout === null) {
      return;
    }
    const available = layout.closest<HTMLElement>('[data-main-scroll]') ?? layout;
    const update = (): void => {
      const width = available.getBoundingClientRect().width;
      /*
       * jsdom and the first paint before layout have no width. Keep the
       * declared margin until a real measurement can answer.
       */
      if (width <= 0) {
        return;
      }
      const style = getComputedStyle(layout);
      const rootFontSize =
        Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const value = (name: string, fallback: number): number => {
        const raw = style.getPropertyValue(name).trim();
        const parsed = Number.parseFloat(raw);
        if (!Number.isFinite(parsed)) {
          return fallback;
        }
        if (raw.endsWith('rem')) {
          return parsed * rootFontSize;
        }
        if (raw.endsWith('em')) {
          return parsed * (Number.parseFloat(style.fontSize) || rootFontSize);
        }
        return parsed;
      };
      const required =
        value('--app-page-measure', 812) +
        value('--app-context-width', 288) +
        value('--app-document-margin-gap', 32) +
        value('--app-page-gutter', 24) * 2;
      setMarginFits(width >= required);
    };
    update();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(available);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [hasMargin]);
  useEffect(() => {
    onMarginVisibilityChange?.(hasMargin && marginFits);
  }, [hasMargin, marginFits, onMarginVisibilityChange]);
  const documentHead = (
    <div
      data-document-head
      className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-2 pt-[var(--app-page-gutter-y)]"
    >
      <div className="min-w-[8rem] flex-1">
        {meta !== undefined && (
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-text-disabled">
            {meta}
          </div>
        )}
        {/*
          The name wraps before the actions do (`ADR-0142`): squeezed, it
          became one character per line and the actions ran off the window.
        */}
        <div data-document-title className="min-w-0">
          {title}
        </div>
      </div>
      <div data-document-commands className="flex flex-wrap items-center justify-end gap-1">
        {views}
        {actions}
      </div>
    </div>
  );

  return (
    <PageShell className={className} {...rest}>
      {banner}
      {width === 'wide' ? (
        <PageContentColumn width="full">
          <div className="mx-auto max-w-[var(--app-page-measure)]">{documentHead}</div>
          {children}
        </PageContentColumn>
      ) : (
        <PageContentColumn width={showMargin ? 'with-margin' : 'measure'}>
          <div className="w-full max-w-[var(--app-page-measure)]">{documentHead}</div>
          <div
            ref={layoutRef}
            data-document-layout
            className={`flex min-w-0 items-start justify-start ${
              showMargin ? 'gap-8' : ''
            }`}
          >
            <div
              data-page-reading-column
              className="w-full min-w-0 max-w-[var(--app-page-measure)]"
            >
              {children}
            </div>
            {showMargin ? (
              <div
                data-document-margin
                /*
                 * The note sheet draws a hairline and one spacing step before
                 * its first editable line. Mirror that inset here so the
                 * evidence cards start on the writing's first line, rather than
                 * on the decorative edge above it.
                 */
                className="sticky top-4 h-[calc(100dvh-var(--app-toolbar-height)-2.5rem)] w-[var(--app-context-width)] shrink-0 overflow-visible pt-[calc(1rem+1px)]"
              >
                {margin}
              </div>
            ) : null}
          </div>
        </PageContentColumn>
      )}
    </PageShell>
  );
};

export default DocumentSurface;
