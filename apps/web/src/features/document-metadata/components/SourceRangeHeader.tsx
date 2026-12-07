import { ChevronDown, ChevronRight } from 'lucide-react';
import { isImeComposing } from '@/shared/lib/dom/ime';
import { SOURCE_CHIP_CLASS } from '@/shared/components/source-chip';

interface SourceRangeHeaderProps {
  /** Full source identity shown in the pill. */
  readonly label: string;
  /** Whether the source body below the rule is visible. */
  readonly isExpanded: boolean;
  /** Accessible name for the disclosure control. */
  readonly ariaLabel: string;
  /** Optional id of the source body controlled by the disclosure. */
  readonly controlsId?: string;
  /** Which shared information treatment the rule belongs to. */
  readonly kind: 'preamble' | 'drawer' | 'block';
  /** Whether the control shares a line with the content before it. */
  readonly inline?: boolean;
  /** Whether the native editor caret is resting on this folded header. */
  readonly selected?: boolean;
  /** Toggles the source body. */
  readonly onToggle: () => void;
  /** Leaves the block vertically, back into the surrounding document. */
  readonly onNavigateOut?: ((direction: -1 | 1) => void) | undefined;
}

/**
 * The compact disclosure header for the file preamble segment.
 *
 * Information is present without becoming a second text column. At rest the
 * disclosure is a caption at low contrast, with no rule, icon, border or fill;
 * hover and keyboard focus reveal the control, and expanding adds the source
 * body. Frontmatter has no delimited opening and closing markers, so this is a
 * segment header rather than the block opener (`ADR-0337`).
 *
 * @param props - Header content and disclosure state.
 * @returns A full-width source disclosure header.
 */
const SourceRangeHeader = ({
  label,
  isExpanded,
  ariaLabel,
  controlsId,
  kind,
  inline = false,
  selected = false,
  onToggle,
  onNavigateOut,
}: SourceRangeHeaderProps) => (
  <button
    type="button"
    data-source-range-header
    data-source-range-kind={kind}
    data-source-range-selected={selected ? 'true' : undefined}
    aria-expanded={isExpanded}
    aria-controls={controlsId}
    aria-label={ariaLabel}
    onClick={onToggle}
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
    className={`group items-center text-left focus-visible:outline-none ${
      inline ? 'inline-flex max-w-full' : 'flex w-full'
    } ${
      kind === 'preamble'
        ? 'min-h-6 justify-center'
        : `min-h-4 justify-start ${inline ? 'ml-2' : ''}`
    }`}
  >
    <span
      data-source-range-summary
      className={`${SOURCE_CHIP_CLASS} relative min-w-0 transition-[color,background-color,opacity] duration-fast motion-reduce:transition-none ${
        inline ? 'max-w-full' : 'max-w-[80%]'
      } ${
        kind === 'preamble'
          ? 'gap-1 tracking-[0.01em]'
          : 'gap-0.5'
      } ${
        selected
          ? 'bg-panel-surface/55 text-text-secondary opacity-100'
          : isExpanded
            ? 'text-text-secondary opacity-90 group-hover:bg-bg-ui-hover group-hover:opacity-100'
            : `text-text-secondary ${
                inline ? 'opacity-70' : 'opacity-65'
              } group-hover:bg-bg-ui-hover group-hover:opacity-100 group-focus-visible:bg-bg-ui-hover group-focus-visible:opacity-100`
      }`}
    >
      {isExpanded ? (
        <ChevronDown
          size={kind === 'preamble' ? 10 : 8}
          strokeWidth={1.7}
          aria-hidden="true"
          className="shrink-0"
        />
      ) : (
        <ChevronRight
          size={kind === 'preamble' ? 10 : 8}
          strokeWidth={1.7}
          aria-hidden="true"
          className="shrink-0"
        />
      )}
      <span className="min-w-0 truncate">{label}</span>
    </span>
  </button>
);

export default SourceRangeHeader;
