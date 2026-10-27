import type { HTMLAttributes, ReactNode } from 'react';

/**
 * Shared compact actions used by page toolbars.
 *
 * Tailwind scans source text, so these stay complete literals rather than being
 * assembled from fragments at a call site.
 */
export const PAGE_ACTION_CLASS =
  'flex h-[30px] items-center gap-[7px] rounded-[9px] border border-border-subtle bg-panel-surface px-[10px] text-[10.5px] text-text-secondary backdrop-blur-xl transition-colors hover:bg-panel-strong hover:text-text-primary disabled:opacity-40';

/** A square icon action aligned with {@link PAGE_ACTION_CLASS}. */
export const PAGE_ICON_ACTION_CLASS =
  'grid h-[30px] w-[30px] place-items-center rounded-[9px] text-text-secondary transition-colors hover:bg-panel-surface hover:text-text-primary disabled:opacity-35';

/** The common raised material for a grouped page section or floating pane. */
export const PAGE_PANEL_CLASS =
  'rounded-[var(--app-panel-radius)] border border-border-panel bg-panel-surface shadow-card backdrop-blur-xl';

/** A quieter surface for tools and grouped metadata inside a page. */
export const PAGE_QUIET_PANEL_CLASS =
  'rounded-[var(--app-panel-radius)] bg-quiet-surface backdrop-blur-xl';

/**
 * A continuous working section.
 *
 * Lists and editorial groups use top and bottom rules instead of becoming
 * nested rounded cards. Independent objects keep {@link PAGE_PANEL_CLASS}; a
 * page made of readable rows uses this.
 */
export const PAGE_LEDGER_CLASS =
  'border-y border-border-toolbar';

/** One row in a continuous ledger or feed. */
export const PAGE_LEDGER_ROW_CLASS =
  'border-b border-border-subtle transition-colors last:border-b-0 hover:bg-bg-ui/25';

/** A field that belongs to the page rather than floating above it. */
export const PAGE_FLAT_FIELD_CLASS =
  'border-b border-border-toolbar bg-transparent';

/**
 * A page section separated by a single rule rather than a rounded container.
 *
 * Use this for editorial or analytical sections whose contents belong to the
 * same sheet as the page. Cards remain reserved for independent objects.
 */
export const PAGE_SECTION_CLASS =
  'border-t border-border-toolbar pt-5';

/**
 * One settings section inside the workspace dialog.
 *
 * Settings are part of the same editorial sheet as the rest of the product.
 * Only the dialog itself is an independent object; its groups are separated by
 * rules rather than nested cards.
 */
export const PAGE_SETTINGS_SECTION_CLASS =
  'mt-7 border-t border-border-toolbar pt-5';

/** One continuous row inside a settings group. */
export const PAGE_SETTINGS_ROW_CLASS =
  'border-b border-border-subtle py-3 last:border-b-0';

/** A run of settings rows that belongs to one page-level decision. */
export const PAGE_SETTINGS_GROUP_CLASS =
  'border-y border-border-subtle';

/** An inline status or advisory band with no card material. */
export const PAGE_NOTICE_CLASS =
  'border-l-2 border-border-toolbar pl-3 text-small text-text-secondary';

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
 * It follows the same material and height as the timeline's toolbar so pages
 * change their content, not the window they appear to live in.
 */
export const PageToolbar = ({ children, className = '', ...props }: PageToolbarProps) => (
  <header
    data-da-vinci-topbar
    data-window-drag
    className={`sticky top-0 z-30 flex min-h-[var(--app-toolbar-height)] shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border-toolbar bg-toolbar-surface px-[var(--app-page-gutter)] py-1 backdrop-blur-[var(--app-shell-blur)] backdrop-saturate-[var(--app-shell-saturation)] ${className}`}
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
      width === 'measure'
        ? 'max-w-[var(--app-page-measure)]'
        : width === 'wide'
          ? 'max-w-6xl'
          : ''
    } ${className}`}
    {...props}
  >
    {children}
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
      <p className="mb-1 text-[10.5px] font-medium tracking-[0.08em] text-text-secondary">
        {eyebrow}
      </p>
    )}
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h1 className="truncate text-[20px] font-[600] leading-[1.25] tracking-[-0.025em] text-text-primary">
        {title}
      </h1>
      {meta}
    </div>
    {description !== undefined && (
      <p className="mt-0.5 text-[11px] leading-[1.55] text-text-secondary">{description}</p>
    )}
  </div>
);
