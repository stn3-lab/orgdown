import type { HTMLAttributes, ReactNode } from 'react';

/**
 * A row of numbers, counted from one snapshot.
 *
 * The prototype draws these as small cards; this interface does not put cards
 * inside the work card (`docs/design-system.md` §2), so the row is a rule-bounded
 * band with hairline separators — the same shape the ledger uses. The number is
 * the only thing at display size, because it is the answer; the label names it.
 */
export interface StatGridProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className' | 'role'> {
  /** What the row is about, for a reader who cannot see it. */
  readonly label: string;
  /**
   * How many cells sit in a row once there is room.
   *
   * Below `md` the row is always two wide, so three or four numbers wrap rather
   * than shrink past their measure.
   */
  readonly columns?: 2 | 3 | 4;
  readonly className?: string;
  readonly children: ReactNode;
}

const COLUMN_CLASSES: Readonly<Record<2 | 3 | 4, string>> = {
  2: 'grid-cols-2 [&>*:nth-child(n+3)]:border-t [&>*:nth-child(even)]:border-l',
  3: 'grid-cols-3 [&>*:not(:first-child)]:border-l',
  4: 'grid-cols-2 md:grid-cols-4 [&>*:nth-child(n+3)]:border-t [&>*:nth-child(even)]:border-l md:[&>*:nth-child(n+3)]:border-t-0 md:[&>*:nth-child(n+2)]:border-l',
};

/**
 * The band the cells sit on.
 *
 * @param props - Component props.
 * @returns The rule-bounded row.
 */
export const StatGrid = ({
  label,
  columns = 4,
  className = '',
  children,
  ...rest
}: StatGridProps) => (
  /*
   * A group rather than a section: these numbers belong together, but they are
   * not a landmark — a page that draws twelve months should not also list a
   * thirteenth region for the row above them.
   */
  <div
    {...rest}
    role="group"
    aria-label={label}
    className={`grid border-y border-border-toolbar ${COLUMN_CLASSES[columns]} ${className}`}
  >
    {children}
  </div>
);

export interface StatCellProps {
  /** The number, already formatted for reading. */
  readonly value: string;
  /** What it counts. */
  readonly label: string;
  /**
   * `lead` is a page's headline number; `compact` is a row that stands beside a
   * surface rather than above it.
   */
  readonly size?: 'lead' | 'compact';
}

/** One number with a name under it. */
export const StatCell = ({ value, label, size = 'lead' }: StatCellProps) => (
  <div className="min-w-0 border-border-subtle px-3 py-4">
    <p
      className={`font-semibold tabular-nums text-text-primary ${
        size === 'lead' ? 'text-h1-m' : 'text-small md:text-h3-d'
      }`}
    >
      {value}
    </p>
    <p className="mt-0.5 text-label text-text-secondary">{label}</p>
  </div>
);
