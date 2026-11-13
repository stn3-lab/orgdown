import {
  createContext,
  useContext,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import {
  PageBody,
  PageIdentity,
  PageShell,
  PageToolbar,
  PageWithMargin,
  type PageWidth,
} from './PageFrame';

/** The system-page compositions the shell is allowed to render. */
export type SystemPageArchetype =
  | 'stream'
  | 'collection'
  | 'tasks'
  | 'overview'
  | 'settings';

/** A semantic variation within one archetype, never a raw visual override. */
export type SystemPageMode = 'default' | 'compact' | 'wide';

interface SystemPagePresentation {
  /** The material and width shared by the toolbar and body. */
  readonly width: PageWidth;
  /** Whether the toolbar rests on paper or directly on the window stage. */
  readonly toolbarSurface: 'card' | 'stage';
  /** The page root's layout only; the work-card material remains in the shell. */
  readonly shellClassName: string;
}

const PRESENTATIONS: Readonly<
  Record<SystemPageArchetype, Readonly<Partial<Record<SystemPageMode, SystemPagePresentation>>>>
> = {
  stream: {
    default: {
      width: 'with-margin',
      toolbarSurface: 'card',
      shellClassName: 'relative min-h-full text-text-primary',
    },
    compact: {
      width: 'measure',
      toolbarSurface: 'card',
      shellClassName: 'relative min-h-full text-text-primary',
    },
  },
  collection: {
    default: {
      width: 'wide',
      toolbarSurface: 'stage',
      shellClassName: 'pb-32',
    },
  },
  tasks: {
    default: {
      width: 'measure',
      toolbarSurface: 'card',
      shellClassName: 'flex',
    },
    wide: {
      width: 'wide',
      toolbarSurface: 'card',
      shellClassName: 'flex',
    },
  },
  overview: {
    default: {
      width: 'measure',
      toolbarSurface: 'card',
      shellClassName: 'relative min-h-full text-text-primary',
    },
  },
  settings: {
    default: {
      width: 'full',
      toolbarSurface: 'card',
      shellClassName: 'relative min-h-full text-text-primary',
    },
  },
};

const SystemPageContext = createContext<SystemPagePresentation | null>(null);

/**
 * Reads the presentation chosen by the nearest {@link SystemPageFrame}.
 *
 * @returns The archetype's presentation.
 */
const useSystemPagePresentation = (): SystemPagePresentation => {
  const presentation = useContext(SystemPageContext);
  if (presentation === null) {
    throw new Error('System page controls must be rendered inside SystemPageFrame.');
  }
  return presentation;
};

interface SystemPageFrameProps {
  /** The product-level composition this page belongs to. */
  readonly archetype: SystemPageArchetype;
  /** The accessible destination name. */
  readonly title: string;
  /** A named variation such as the journal's search state or a task board. */
  readonly mode?: SystemPageMode;
  /** Whether the page owns the available height instead of growing with content. */
  readonly fill?: boolean;
  /** Page content. */
  readonly children: ReactNode;
  /** Native behaviour and data attributes for the page root. */
  readonly shellProps?: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'>;
}

/**
 * The root of a system page.
 *
 * Pages choose a semantic archetype, not a raw toolbar material or width. This
 * keeps every system destination on the same shell contract and leaves only
 * intentional, named differences between the stream, collections and tasks.
 *
 * @param props - Component props.
 * @returns The page's shared root and identity.
 */
export const SystemPageFrame = ({
  archetype,
  title,
  mode = 'default',
  fill = false,
  children,
  shellProps,
}: SystemPageFrameProps) => {
  const presentation = PRESENTATIONS[archetype][mode];
  if (presentation === undefined) {
    throw new Error(`Unsupported ${archetype} page mode: ${mode}`);
  }
  return (
    <SystemPageContext.Provider value={presentation}>
      <PageShell
        data-system-page
        className={presentation.shellClassName}
        fill={fill}
        {...shellProps}
      >
        <PageIdentity title={title} />
        {children}
      </PageShell>
    </SystemPageContext.Provider>
  );
};

interface SystemPageToolbarProps
  extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'className'> {
  /** Toolbar controls. */
  readonly children: ReactNode;
  /** Layout classes for the toolbar root. */
  readonly className?: string;
  /** Layout classes for the toolbar content column. */
  readonly contentClassName?: string;
}

/**
 * The sticky strip belonging to a {@link SystemPageFrame}.
 *
 * @param props - Toolbar content and layout-only classes.
 * @returns The page toolbar.
 */
export const SystemPageToolbar = ({
  children,
  className = '',
  contentClassName = '',
  ...props
}: SystemPageToolbarProps) => {
  const presentation = useSystemPagePresentation();
  return (
    <PageToolbar
      width={presentation.width}
      surface={presentation.toolbarSurface}
      className={className}
      contentClassName={contentClassName}
      {...props}
    >
      {children}
    </PageToolbar>
  );
};

interface SystemPageBodyProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Page content. */
  readonly children: ReactNode;
  /** The stream's contextual margin, when it has one. */
  readonly margin?: ReactNode;
  /**
   * Whether the supplied margin currently occupies a column.
   *
   * A page may keep an empty margin mounted to preserve the reading surface
   * across later selections. That placeholder must not keep the body aligned
   * as if a second column were visible.
   */
  readonly marginVisible?: boolean | undefined;
  /** Whether the body takes the remaining height from its page shell. */
  readonly fill?: boolean;
}

/**
 * The working area belonging to a {@link SystemPageFrame}.
 *
 * A supplied margin turns the body into the stream's reading-plus-margin
 * composition. The frame still owns the width, so a page cannot choose a wider
 * material simply by rendering a margin.
 *
 * @param props - Page content and an optional contextual margin.
 * @returns The page's working column.
 */
export const SystemPageBody = ({
  children,
  margin,
  marginVisible,
  fill = false,
  className = '',
  ...props
}: SystemPageBodyProps) => {
  const presentation = useSystemPagePresentation();
  if (margin !== undefined && margin !== null) {
    return (
      <PageWithMargin
        data-page-body
        width={presentation.width}
        margin={margin}
        marginVisible={marginVisible}
        fill={fill}
        className={`${fill ? 'min-h-0 flex-1' : ''} ${className}`}
        {...props}
      >
        {children}
      </PageWithMargin>
    );
  }
  return (
    <PageBody
      width={presentation.width}
      fill={fill}
      className={className}
      {...props}
    >
      {children}
    </PageBody>
  );
};
