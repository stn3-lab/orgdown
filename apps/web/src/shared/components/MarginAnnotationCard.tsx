import type { CSSProperties, ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/** The kinds of evidence a document margin can carry. */
export type MarginAnnotationKind = 'reference' | 'information' | 'comment';

interface MarginAnnotationCardProps {
  /** What the annotation is, which selects its quiet marker colour. */
  readonly kind: MarginAnnotationKind;
  /** The one-line subject of the annotation. */
  readonly title: string;
  /** An optional one-line summary shown below the title. */
  readonly summary?: string;
  /** Small facts such as `3 条`, `L12–18` or a source date. */
  readonly meta?: string;
  /** Whether the detail area is open. */
  readonly expanded?: boolean;
  /** Opens the related source or focuses the annotation. */
  readonly onActivate?: (() => void) | undefined;
  /** Expands or folds the detail area. Omit when there is no detail area. */
  readonly onToggle?: (() => void) | undefined;
  /** Whether the primary action must not lead anywhere right now. */
  readonly disabled?: boolean;
  /** Explicit accessible name for the primary action. */
  readonly activateLabel?: string;
  /** Additional classes supplied by the margin that places this card. */
  readonly className?: string;
  /** Placement supplied by the margin's layout arithmetic. */
  readonly style?: CSSProperties;
  /** One object-level action, such as opening the card's source. */
  readonly action?: ReactNode;
  /** Detail rows rendered only while the card is open. */
  readonly children?: ReactNode;
}

const KIND_COPY: Record<
  MarginAnnotationKind,
  {
    readonly label: string;
    readonly dot: string;
    readonly text: string;
    readonly edge: string;
  }
> = {
  reference: {
    label: '引用',
    dot: 'bg-margin-reference',
    text: 'text-margin-reference',
    edge: 'bg-margin-reference',
  },
  information: {
    label: '信息',
    dot: 'bg-margin-information',
    text: 'text-margin-information',
    edge: 'bg-margin-information',
  },
  comment: {
    label: '评论',
    dot: 'bg-margin-comment',
    text: 'text-margin-comment',
    edge: 'bg-margin-comment',
  },
};

/**
 * One compact annotation in a document margin.
 *
 * References, document information and future comments share this surface so
 * their hierarchy and interactions do not drift. The kind changes only a small
 * dot, label and edge, never the whole card fill. The default card is a summary;
 * detail is rendered inside its own scrollable region when expanded.
 *
 * @param props - Component props.
 * @returns The compact annotation card.
 */
const MarginAnnotationCard = ({
  kind,
  title,
  summary,
  meta,
  expanded = false,
  onActivate,
  onToggle,
  disabled = false,
  activateLabel,
  className = '',
  style,
  action,
  children,
}: MarginAnnotationCardProps) => {
  const copy = KIND_COPY[kind];
  const detail = onToggle === undefined ? null : children;

  return (
    <article
      data-margin-card
      data-margin-kind={kind}
      data-expanded={expanded ? 'true' : undefined}
      className={`relative overflow-hidden rounded-[8px] border border-border-panel bg-panel-surface px-2 py-1.5 transition-colors hover:border-border-subtle ${className}`}
      style={style}
    >
      <span
        aria-hidden="true"
        className={`absolute left-0 top-2 h-4 w-0.5 rounded-r-full ${copy.edge}`}
      />
      <div className="flex min-w-0 items-start gap-1.5 pl-0.5">
        <span
          aria-hidden="true"
          className={`mt-[5px] size-1.5 shrink-0 rounded-full ${copy.dot}`}
        />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={`shrink-0 text-caption ${copy.text}`}>{copy.label}</span>
            {meta !== undefined && meta !== '' && (
              <span className="min-w-0 truncate text-caption tabular-nums text-text-disabled">
                {meta}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label={activateLabel ?? `${copy.label}：${title}`}
            aria-disabled={disabled}
            onClick={() => {
              if (!disabled) {
                onActivate?.();
              }
            }}
            className="mt-0.5 block w-full min-w-0 text-left disabled:cursor-default aria-disabled:cursor-default"
          >
            <span className="block truncate text-label font-medium leading-4 text-text-primary">
              {title}
            </span>
            {summary !== undefined && summary !== '' && (
              <span className="mt-0.5 block truncate text-caption leading-4 text-text-secondary">
                {summary}
              </span>
            )}
          </button>
        </div>
        {action}
        {onToggle !== undefined && (
          <button
            type="button"
            aria-label={`${expanded ? '收起' : '展开'}：${title}`}
            aria-expanded={expanded}
            onClick={onToggle}
            className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[4px] text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
          >
            <ChevronDown
              size={12}
              strokeWidth={1.7}
              aria-hidden="true"
              className={`transition-transform duration-fast motion-reduce:transition-none ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        )}
      </div>
      {expanded && detail !== null && (
        <div className="mt-1.5 max-h-[min(48vh,22rem)] overflow-y-auto border-t border-border-subtle pt-1.5">
          {detail}
        </div>
      )}
    </article>
  );
};

export default MarginAnnotationCard;
