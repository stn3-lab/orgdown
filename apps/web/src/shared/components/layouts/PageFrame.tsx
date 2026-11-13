import type { HTMLAttributes, ReactNode } from 'react';

/**
 * Shared compact actions used by page toolbars.
 *
 * Tailwind scans source text, so these stay complete literals rather than being
 * assembled from fragments at a call site.
 */
/*
 * A toolbar action is a word or a glyph, not a small card. The border and the
 * raised fill made every toolbar read as a row of buttons competing with the
 * page's one solid action; the prototype's toolbar is a line of quiet marks
 * whose affordance is the hover (`docs/design-system.md` §2).
 */
export const PAGE_ACTION_CLASS =
  'flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary disabled:opacity-40';

/** A square icon action aligned with {@link PAGE_ACTION_CLASS}. */
export const PAGE_ICON_ACTION_CLASS =
  'grid h-7 w-7 place-items-center rounded-[8px] text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary disabled:opacity-35';

/** The common raised material for a grouped page section or floating pane. */
export const PAGE_PANEL_CLASS =
  'rounded-[var(--app-panel-radius)] border border-border-panel bg-panel-surface shadow-card';

/**
 * A continuous working section.
 *
 * Lists and editorial groups use top and bottom rules instead of becoming
 * nested rounded cards. Independent objects keep {@link PAGE_PANEL_CLASS}; a
 * page made of readable rows uses this.
 */
export const PAGE_LEDGER_CLASS = 'border-y border-border-toolbar';

/** One row in a continuous ledger or feed. */
export const PAGE_LEDGER_ROW_CLASS =
  'border-b border-border-subtle transition-colors last:border-b-0 hover:bg-bg-ui-hover';

/**
 * A page section separated by a single rule rather than a rounded container.
 *
 * Use this for editorial or analytical sections whose contents belong to the
 * same sheet as the page. Cards remain reserved for independent objects.
 */
export const PAGE_SECTION_CLASS = 'border-t border-border-toolbar pt-5';

/** An inline status or advisory band with no card material. */
export const PAGE_NOTICE_CLASS =
  'border-l-2 border-border-default pl-3 text-label text-text-secondary';

/**
 * The visible name of a page or document.
 *
 * A page title is content: it shares the page rail with the working column,
 * scrolls with it, and never becomes a sticky title bar. The prototype uses
 * 30px on a phone and 26px from `sm` upward.
 */
export const PAGE_TITLE_CLASS =
  'font-sans text-h1-m font-semibold tracking-[-0.025em] text-text-primary sm:text-page-title';

/**
 * The name of an open document.
 *
 * A document identity names the thing already open; it is not the document's
 * first heading. The prototype sets it in the content serif: 28px on a phone
 * and 34px from `sm` upward. The phone line height is explicit so the read-only
 * heading and the inline title field share the same line box.
 */
export const DOCUMENT_IDENTITY_CLASS =
  'font-content-serif text-[28px] leading-[42px] font-medium tracking-[-0.03em] text-text-primary sm:text-doc-title sm:leading-[37px]';

interface PageShellProps extends HTMLAttributes<HTMLDivElement> {
  /** Page content. */
  readonly children: ReactNode;
  /** Whether the page owns the viewport height instead of growing with content. */
  readonly fill?: boolean;
}

/** The width a page asks its toolbar and body to share. */
export type PageWidth = 'measure' | 'wide' | 'full' | 'with-margin';

const PAGE_WIDTH_CLASS: Readonly<Record<PageWidth, string>> = {
  measure: 'max-w-[var(--app-page-measure)]',
  wide: 'max-w-6xl',
  full: '',
  'with-margin':
    'max-w-[calc(var(--app-page-measure)+var(--app-context-width)+var(--app-document-margin-gap)+var(--app-page-gutter)+var(--app-page-gutter))]',
};

interface PageContentColumnProps extends HTMLAttributes<HTMLDivElement> {
  /** The width the column keeps on a window with room to spare. */
  readonly width?: PageWidth;
  /** Content inside the page's shared gutter and measure. */
  readonly children: ReactNode;
}

/**
 * The one horizontal column a page uses for its toolbar and its body.
 *
 * A toolbar and a body that each centre on their own measure drift away from
 * one another as the window changes. The column therefore shares one maximum
 * width and one centre line: below that width it uses the card, above it the
 * content stops growing and the remaining space is balanced on both sides.
 *
 * @param props - Component props.
 * @returns The page's horizontal content column.
 */
export const PageContentColumn = ({
  width = 'measure',
  className = '',
  children,
  ...props
}: PageContentColumnProps) => (
  <div
    data-page-column={width}
    className={`mx-auto w-full px-[var(--app-page-gutter)] ${PAGE_WIDTH_CLASS[width]} ${className}`}
    {...props}
  >
    {children}
  </div>
);

/**
 * The common page root.
 *
 * It inherits the content card's material; pages do not paint a second
 * dashboard background inside it.
 */
export const PageShell = ({
  children,
  className = '',
  fill = false,
  ...props
}: PageShellProps) => (
  <div
    className={`${
      fill ? 'flex h-full min-h-0 flex-col overflow-hidden' : 'min-h-full'
    } text-text-primary ${className}`}
    {...props}
  >
    {children}
  </div>
);

interface PageToolbarProps extends HTMLAttributes<HTMLElement> {
  /** Controls and live state belonging to the working surface. */
  readonly children: ReactNode;
  /** The body width this toolbar should stand above. */
  readonly width?: PageWidth;
  /** Classes for the toolbar's inner content column. */
  readonly contentClassName?: string;
  /** Whether the toolbar stands on the work card or the window stage. */
  readonly surface?: 'card' | 'stage';
}

/**
 * The compact strip shared by every working surface.
 *
 * It is part of the card, not a second material: paper behind it so scrolled
 * content cannot show through, no divider, no blur. It follows the same height
 * as the timeline's toolbar so pages change their content, not the window they
 * appear to live in.
 */
export const PageToolbar = ({
  children,
  className = '',
  contentClassName = '',
  width = 'measure',
  surface = 'card',
  ...props
}: PageToolbarProps) => (
  <header
    data-page-toolbar
    data-app-topbar
    data-window-drag
    className={`sticky top-0 z-30 min-h-[var(--app-toolbar-height)] shrink-0 ${
      surface === 'stage'
        ? 'bg-bg-base/55 backdrop-blur-md'
        : 'bg-bg-content'
    } ${className}`}
    {...props}
  >
    <PageContentColumn
      data-page-toolbar-content
      width={width}
      className={`flex min-h-[var(--app-toolbar-height)] flex-wrap items-center gap-x-3 gap-y-2 py-1 ${contentClassName}`}
    >
      {children}
    </PageContentColumn>
  </header>
);

interface PageBodyProps extends HTMLAttributes<HTMLDivElement> {
  /** Page content. */
  readonly children: ReactNode;
  /** The width the page needs for its own composition. */
  readonly width?: PageWidth;
  /** Whether the body takes the remaining height from its page shell. */
  readonly fill?: boolean;
}

/** The page's working area, with one shared gutter and width rhythm. */
export const PageBody = ({
  children,
  className = '',
  width = 'measure',
  fill = false,
  ...props
}: PageBodyProps) => (
  <PageContentColumn
    data-page-body
    width={width}
    className={`${fill ? 'flex min-h-0 flex-1 flex-col py-0' : 'py-[var(--app-page-gutter-y)]'} ${className}`}
    {...props}
  >
    <div
      data-page-body-content
      className={fill ? 'flex min-h-0 flex-1 flex-col' : undefined}
    >
      {children}
    </div>
  </PageContentColumn>
);

interface PageWithMarginProps extends HTMLAttributes<HTMLDivElement> {
  /** The reading column. */
  readonly children: ReactNode;
  /** The second column, drawn only where a window has room for it (`ADR-0283`). */
  readonly margin?: ReactNode;
  /** Whether the margin currently occupies a column. */
  readonly marginVisible?: boolean | undefined;
  /** The complete column width, when a page archetype owns the measurement. */
  readonly width?: PageWidth;
  /** Whether the reading column takes the remaining height from its page shell. */
  readonly fill?: boolean;
}

/**
 * A reading column with a margin of its own.
 *
 * The margin is a property of the page rather than of a widget: the journal
 * keeps what it refers to beside the stream, and a document keeps its material
 * beside the text. The reading column never gives way for it — it keeps its
 * measure, and the margin claims width only on the windows that have it.
 *
 * The width is the measure plus the margin plus the gap between them. Drawing
 * or hiding the margin changes only the right edge; the reading rail stays put.
 *
 * @param props - Component props.
 * @returns The composed page area.
 */
export const PageWithMargin = ({
  children,
  margin,
  marginVisible,
  width,
  fill = false,
  className = '',
  ...props
}: PageWithMarginProps) => {
  const hasMargin =
    marginVisible ?? (margin !== undefined && margin !== null);
  return (
    <PageContentColumn
      width={
        hasMargin
          ? (width ?? 'with-margin')
          : width === 'with-margin' || width === undefined
            ? 'measure'
            : width
      }
      className={`flex items-start gap-8 ${
        hasMargin ? 'justify-start' : 'justify-center'
      } ${className}`}
      {...props}
    >
      <div
        data-page-reading-column
        className={`w-full min-w-0 max-w-[var(--app-page-measure)] ${
          fill ? 'flex h-full min-h-0 flex-1 flex-col' : ''
        }`}
      >
        {children}
      </div>
      {hasMargin && (
        <div data-page-context-margin className="shrink-0">
          {margin}
        </div>
      )}
    </PageContentColumn>
  );
};

interface PageIdentityProps {
  /** The destination's accessible name. */
  readonly title: string;
  /** The width the title shares with the page body. */
  readonly width?: PageWidth;
  /** Extra classes for the title's own content column. */
  readonly className?: string;
}

/**
 * The accessible name of a destination.
 *
 * The work strip already names the destination. The heading remains in the
 * accessibility tree so every route still has exactly one `h1`, but it is not
 * painted again as a title row inside the paper.
 */
export const PageIdentity = ({
  title,
  className = '',
}: PageIdentityProps) => (
  <h1 data-page-identity className={`sr-only ${className}`}>
    {title}
  </h1>
);
