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
  'flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-40';

/** A square icon action aligned with {@link PAGE_ACTION_CLASS}. */
export const PAGE_ICON_ACTION_CLASS =
  'grid h-7 w-7 place-items-center rounded-[8px] text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-35';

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
  'border-b border-border-subtle transition-colors last:border-b-0 hover:bg-bg-ui/25';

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

interface PageShellProps extends HTMLAttributes<HTMLDivElement> {
  /** Page content. */
  readonly children: ReactNode;
}

/**
 * The common page root.
 *
 * It inherits the content card's material; pages do not paint a second
 * dashboard background inside it.
 */
export const PageShell = ({ children, className = '', ...props }: PageShellProps) => (
  <div className={`min-h-full text-text-primary ${className}`} {...props}>
    {children}
  </div>
);

interface PageToolbarProps extends HTMLAttributes<HTMLElement> {
  /** Toolbar controls, title and metadata. */
  readonly children: ReactNode;
}

/**
 * The compact strip shared by every working surface.
 *
 * It is part of the card, not a second material: paper behind it so scrolled
 * content cannot show through, no divider, no blur. It follows the same height
 * as the timeline's toolbar so pages change their content, not the window they
 * appear to live in.
 */
export const PageToolbar = ({ children, className = '', ...props }: PageToolbarProps) => (
  <header
    data-app-topbar
    data-window-drag
    className={`sticky top-0 z-30 flex min-h-[var(--app-toolbar-height)] shrink-0 flex-wrap items-center gap-x-3 gap-y-2 bg-bg-content px-[var(--app-page-gutter)] py-1 ${className}`}
    {...props}
  >
    {children}
  </header>
);

interface PageBodyProps extends HTMLAttributes<HTMLDivElement> {
  /** Page content. */
  readonly children: ReactNode;
  /** The width the page needs for its own composition. */
  readonly width?: 'measure' | 'wide' | 'full';
}

/** The page's working area, with one shared gutter and width rhythm. */
export const PageBody = ({
  children,
  className = '',
  width = 'measure',
  ...props
}: PageBodyProps) => (
  <div
    className={`mx-auto w-full px-[var(--app-page-gutter)] ${
      width === 'measure' ? 'max-w-[var(--app-page-measure)]' : width === 'wide' ? 'max-w-6xl' : ''
    } ${className}`}
    {...props}
  >
    {children}
  </div>
);

interface PageWithMarginProps extends HTMLAttributes<HTMLDivElement> {
  /** The reading column. */
  readonly children: ReactNode;
  /** The second column, drawn only where a window has room for it (`ADR-0283`). */
  readonly margin?: ReactNode;
}

/**
 * A reading column with a margin of its own.
 *
 * The margin is a property of the page rather than of a widget: the journal
 * keeps what it refers to beside the stream, and a document keeps its material
 * beside the text. The reading column never gives way for it — it keeps its
 * measure, and the margin claims width only on the windows that have it.
 *
 * The width is the measure plus the margin plus the gap between them, so a page
 * with an empty margin is centred exactly as a page without one.
 *
 * @param props - Component props.
 * @returns The composed page area.
 */
export const PageWithMargin = ({
  children,
  margin,
  className = '',
  ...props
}: PageWithMarginProps) => (
  <div
    className={`mx-auto flex w-full items-start justify-center gap-8 px-[var(--app-page-gutter)] ${
      margin === undefined || margin === null
        ? 'max-w-[var(--app-page-measure)]'
        : 'max-w-[calc(var(--app-page-measure)+var(--app-context-width)+2rem)]'
    } ${className}`}
    {...props}
  >
    <div className="w-full min-w-0 max-w-[var(--app-page-measure)]">{children}</div>
    {margin}
  </div>
);

interface PageHeadingProps {
  /** Small context label above the page's name. */
  readonly eyebrow?: string;
  /** The page's visible name. */
  readonly title: string;
  /** One short sentence explaining what the page is for. */
  readonly description?: string;
  /** Counts or status that belong to the title. */
  readonly meta?: ReactNode;
}

/** The shared title block used when a page needs an introduction. */
export const PageHeading = ({ eyebrow, title, description, meta }: PageHeadingProps) => (
  <div className="min-w-0">
    {eyebrow !== undefined && (
      <p className="mb-1 text-caption font-medium tracking-[0.08em] text-text-secondary">
        {eyebrow}
      </p>
    )}
    {/*
      One line, because the toolbar is one line: a title stacked over its own
      sentence is a page header inside a window header. The description follows
      the name at reading size and truncates before the actions do.
    */}
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
      <h1 className="truncate text-h1-m font-semibold tracking-[-0.032em] text-text-primary">
        {title}
      </h1>
      {meta}
      {description !== undefined && (
        <p className="min-w-0 truncate text-label text-text-secondary">{description}</p>
      )}
    </div>
  </div>
);
