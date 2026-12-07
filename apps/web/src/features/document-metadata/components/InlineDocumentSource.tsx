import { ChevronDown, ChevronRight } from 'lucide-react';
import { isImeComposing } from '@/shared/lib/dom/ime';
import SourceRangeHeader from './SourceRangeHeader';
import { SOURCE_CHIP_CLASS } from '@/shared/components/source-chip';

/** The source shapes an inline document information block can take. */
export type InlineDocumentSourceShape = 'preamble' | 'keyword' | 'drawer' | 'block';

interface InlineDocumentSourceProps {
  /** Compact name shown for the source. */
  readonly label: string;
  /** Exact source owned by this block. */
  readonly source: string;
  /** Whether this is a one-line keyword, drawer, or delimited block. */
  readonly shape: InlineDocumentSourceShape;
  /** Whether the real CodeMirror source body is visible. */
  readonly expanded?: boolean;
  /** Whether the folded header shares the preceding line. */
  readonly inline?: boolean;
  /** Whether the native caret rests on this folded header. */
  readonly selected?: boolean;
  /** Whether a drawer or block reached its closing marker. */
  readonly closed?: boolean;
  /** Opens or closes the native source body. */
  readonly onToggle?: ((expanded: boolean) => void) | undefined;
  /** Leaves a folded header vertically. */
  readonly onNavigateOut?: ((direction: -1 | 1) => void) | undefined;
}

/**
 * The source line that names a drawer or delimited block.
 *
 * The collapsed row speaks the file's own language: `#+BEGIN_QUOTE` and
 * `:PROPERTIES:` are easier to relate to the source than a generated name like
 * “block quote”. The first line is also where the source returns when expanded,
 * so both faces point at the same place.
 *
 * @param source - Exact source owned by the block.
 * @returns The first source line exactly as written.
 */
const openingLineOf = (source: string): string => source.split('\n')[0]?.trimEnd() ?? '';

interface SourceRangeGlyphProps {
  /** Whether the source range is open. */
  readonly expanded: boolean;
  /** Interaction classes supplied by the surrounding disclosure control. */
  readonly className?: string;
}

/**
 * The one arrow both disclosure states use.
 *
 * Collapsed source and an expanded source opener had two different arrow
 * implementations. Their text and padding could agree while the controls still
 * jumped sideways when disclosure changed. Both faces now mount this same
 * one-rem box immediately after the source label.
 *
 * @param props - Current disclosure state.
 * @returns The square arrow slot.
 */
const SourceRangeGlyph = ({ expanded, className = '' }: SourceRangeGlyphProps) => (
  <span
    data-source-range-disclosure={expanded ? 'expanded' : 'collapsed'}
    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center ${className}`}
  >
    {expanded ? (
      <ChevronDown size={11} strokeWidth={1.8} aria-hidden="true" />
    ) : (
      <ChevronRight size={10} strokeWidth={1.8} aria-hidden="true" />
    )}
  </span>
);

interface SourceRangeToggleProps {
  /** Opening source line used in the accessible name. */
  readonly sourceName: string;
  /** Whether the source range is open. */
  readonly expanded?: boolean;
  /** Leaves a source range vertically through the native editor. */
  readonly onNavigateOut?: ((direction: -1 | 1) => void) | undefined;
  /** Closes the expanded source range. */
  readonly onToggle: (() => void) | undefined;
}

/**
 * The compact disclosure control attached to an expanded source opener.
 *
 * Expanded source remains native CodeMirror text, so the control sits in a
 * one-character inline widget immediately after the opener. It follows the
 * source instead of occupying a second gutter and cannot be confused with the
 * outline chevrons on the left.
 *
 * @param props - Source identity and disclosure callbacks.
 * @returns An inline close control.
 */
export const SourceRangeToggle = ({
  sourceName,
  expanded = true,
  onNavigateOut,
  onToggle,
}: SourceRangeToggleProps) => (
  <button
    type="button"
    data-source-range-toggle
    aria-expanded={expanded}
    aria-label={`${expanded ? '收起' : '展开'} ${sourceName}`}
    title={`${expanded ? '收起' : '展开'} ${sourceName}`}
    onClick={() => onToggle?.()}
    onKeyDown={(event) => {
      if (isImeComposing(event)) {
        return;
      }
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
        return;
      }
      if (onNavigateOut === undefined) {
        return;
      }
      event.preventDefault();
      onNavigateOut(event.key === 'ArrowDown' ? 1 : -1);
    }}
    className="inline-flex shrink-0 items-center justify-center rounded-[4px] text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-border-default"
  >
    <SourceRangeGlyph expanded={expanded} />
  </button>
);

/**
 * One piece of Org source shown in the document it belongs to.
 *
 * Drawers and delimited blocks use the same native CodeMirror text as the rest
 * of the file. This component draws only their disclosure control: a full source
 * marker while folded, and a small chevron at the opening line while expanded.
 * The source body is real editor text, so mouse selection, IME composition,
 * undo, and vertical caret motion do not cross into a second editing model.
 *
 * @param props - Component props.
 * @returns The inline keyword, source marker, or disclosure control.
 */
const InlineDocumentSource = ({
  label,
  source,
  shape,
  expanded = false,
  inline = false,
  selected = false,
  closed = true,
  onToggle,
  onNavigateOut,
}: InlineDocumentSourceProps) => {
  if (shape === 'keyword') {
    return (
      <span
        data-inline-document-source="keyword"
        data-inline-document-label={label}
        className={SOURCE_CHIP_CLASS}
      >
        {source}
      </span>
    );
  }

  const title = label === '' ? '原文' : label;
  const sourceLine = openingLineOf(source);
  const sourceName = sourceLine.trim() === '' ? title : sourceLine.trim();

  if ((shape === 'drawer' || shape === 'block') && expanded) {
    return (
      <span
        data-inline-document-source={shape}
        data-inline-document-label={label}
        data-inline-document-expanded="true"
        className="inline-flex align-middle"
      >
        <SourceRangeToggle
          sourceName={sourceName}
          onToggle={onToggle === undefined ? undefined : () => onToggle(false)}
          onNavigateOut={onNavigateOut}
        />
      </span>
    );
  }

  if (shape === 'drawer' || shape === 'block') {
    return (
      <span
        data-inline-document-source={shape}
        data-inline-document-label={label}
        data-inline-document-expanded="false"
        className="inline-flex max-w-full items-center align-middle"
      >
        <button
          type="button"
          data-source-range-header
          data-source-range-kind={shape}
          data-source-range-selected={selected ? 'true' : undefined}
          aria-expanded="false"
          aria-label={`展开 ${sourceName}`}
          title={`展开 ${sourceName}`}
          onClick={() => onToggle?.(true)}
          onKeyDown={(event) => {
            if (isImeComposing(event)) {
              return;
            }
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
              return;
            }
            if (onNavigateOut === undefined) {
              return;
            }
            event.preventDefault();
            onNavigateOut(event.key === 'ArrowDown' ? 1 : -1);
          }}
          className="group inline-flex max-w-full items-center border-0 bg-transparent p-0 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-border-default"
        >
          <span
            className={`${SOURCE_CHIP_CLASS} whitespace-pre transition-colors hover:bg-bg-ui-hover ${
              selected ? 'bg-panel-surface/75' : ''
            }`}
          >
            <span className="min-w-0 overflow-hidden text-ellipsis whitespace-pre">
              {sourceLine}
            </span>
            {!closed && (
              <span className="ml-1 shrink-0 font-sans text-caption text-functional-error">
                未闭合
              </span>
            )}
          </span>
          <span className="ml-[0.125rem] inline-flex shrink-0">
            <SourceRangeGlyph
              expanded={false}
              className="rounded-[4px] text-text-disabled transition-[color,background-color] duration-fast group-hover:bg-bg-ui-hover group-hover:text-text-secondary motion-reduce:transition-none"
            />
          </span>
        </button>
      </span>
    );
  }

  /*
   * A preamble is a segment rather than a delimited source range. Its header
   * remains a quiet centered line because it has no opening marker of its own.
   */
  return (
    <section
      data-inline-document-source={shape}
      data-inline-document-label={label}
      data-inline-document-expanded={String(expanded)}
      className="min-w-0"
    >
      <SourceRangeHeader
        label={expanded ? label : title}
        isExpanded={expanded}
        inline={inline}
        selected={selected}
        ariaLabel={`${expanded ? '收起' : '展开'}${title}`}
        kind={shape}
        onToggle={() => onToggle?.(!expanded)}
        onNavigateOut={onNavigateOut}
      />
      {!closed && (
        <span className="block px-2 text-caption text-functional-error">未闭合</span>
      )}
    </section>
  );
};

export default InlineDocumentSource;
