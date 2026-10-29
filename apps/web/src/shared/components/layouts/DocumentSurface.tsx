import type { HTMLAttributes, ReactNode } from 'react';
import { PageShell, PageWithMargin } from './PageFrame';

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
   * The readings of one document: the same address, three ways to look at it.
   *
   * Passed in rather than built here because the surface must not know which
   * readings a note has; the address decides that (`ADR-0285`).
   */
  readonly views?: ReactNode;
  /**
   * The document's controls, at the end of the toolbar.
   *
   * One visible action and one menu: a header of thirteen equally weighted
   * buttons is a header nobody reads (`ADR-0285`).
   */
  readonly actions?: ReactNode;
  /** Said above the toolbar while something is about to happen to the document. */
  readonly banner?: ReactNode;
  /**
   * How the body is drawn: on the reading measure, or across the whole card.
   *
   * A canvas is not read in a column, so it claims the card; the text keeps its
   * measure however wide the window is.
   */
  readonly width?: 'measure' | 'wide';
  /** The second column beside the reading column (`ADR-0283`). */
  readonly margin?: ReactNode;
  /** The document itself. */
  readonly children: ReactNode;
}

/**
 * One document, whatever it is being read as (`ADR-0285`).
 *
 * The body, its references and the canvas are three readings of one object, so
 * they share one surface: the same toolbar, the same place for the name, and the
 * same edge for the material beside it. Before this each reading built its own
 * header, and the two grew apart — one carried thirteen icon buttons, the other
 * a page heading.
 *
 * The toolbar is the same card as the page (`ADR-0268`): paper behind it so the
 * text cannot show through while scrolling, and no second material of its own.
 * On a window too short for a header — a phone with the keyboard up — it scrolls
 * away with the page instead of sitting over the writing (`ADR-0178`).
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
  children,
  className = '',
  ...rest
}: DocumentSurfaceProps) => (
  <PageShell className={className} {...rest}>
    {banner}
    <header
      data-app-topbar
      data-window-drag
      className="sticky top-0 z-30 mb-5 flex min-h-[var(--app-toolbar-height)] flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border-toolbar bg-bg-content px-[var(--app-page-gutter)] py-2 [@media(max-height:600px)]:static"
    >
      <div className="min-w-[8rem] flex-1">
        {/*
          The name wraps before the actions do (`ADR-0142`): squeezed, it became
          one character per line and the actions ran off the window.
        */}
        <div className="min-w-0">{title}</div>
        {meta !== undefined && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-text-disabled">{meta}</div>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1">
        {views}
        {actions}
      </div>
    </header>
    {width === 'wide' ? (
      <div className="px-[var(--app-page-gutter)]">{children}</div>
    ) : (
      <PageWithMargin margin={margin}>{children}</PageWithMargin>
    )}
  </PageShell>
);

export default DocumentSurface;
