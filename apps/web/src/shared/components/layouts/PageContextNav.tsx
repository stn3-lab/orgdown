import type { ReactNode } from 'react';

/** The two spacing roles a page-owned context map can have. */
export type PageContextNavVariant = 'inline' | 'section';

interface PageContextNavProps {
  /** The map's accessible name. */
  readonly label: string;
  /** Navigation choices. */
  readonly children: ReactNode;
  /** Whether the map heads a section or continues the toolbar. */
  readonly variant?: PageContextNavVariant;
}

const VARIANT_CLASS: Readonly<Record<PageContextNavVariant, string>> = {
  inline: 'gap-0.5 border-b border-border-toolbar pb-3',
  section: 'mb-5 gap-1 border-b border-border-toolbar pb-2',
};

/**
 * The page-owned copy of a destination's contextual map.
 *
 * Above `lg`, the rail owns the map. This component is therefore visible only
 * where the rail is absent, so a task list or settings section cannot appear
 * twice in the same window.
 *
 * @param props - Accessible label, choices and spacing role.
 * @returns The narrow-window context navigation.
 */
const PageContextNav = ({
  label,
  children,
  variant = 'inline',
}: PageContextNavProps) => (
  <nav
    aria-label={label}
    data-page-context-nav
    data-context-navigation-owner="page"
    className={`flex flex-wrap items-center lg:hidden ${VARIANT_CLASS[variant]}`}
  >
    {children}
  </nav>
);

export default PageContextNav;
