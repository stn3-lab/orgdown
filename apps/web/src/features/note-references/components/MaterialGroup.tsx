import type { CSSProperties } from 'react';
import { materialGroupHeight } from '../model/material-card';
import type { NoteMaterial } from '../model/note-material';
import MaterialCard from './MaterialCard';

interface MaterialGroupProps {
  /** One-based paragraph number, or `null` when the text no longer has it. */
  readonly paragraph: number | null;
  /** Zero-based line the paragraph begins on. */
  readonly line: number;
  /** Materials written in this paragraph. */
  readonly items: readonly NoteMaterial[];
  /** Stable evidence identities, one per material. */
  readonly evidenceKeys?: readonly string[];
  /** Ordinal of the first material in the document-wide material list. */
  readonly firstOrdinal: number;
  /** Whether the material index describes the last saved version. */
  readonly stale?: boolean;
  /** Whether this paragraph contains the caret. */
  readonly active?: boolean;
  /**
   * Whether the group names its paragraph and draws its own quiet surface.
   *
   * The desktop margin omits this: the connector and spine already say which
   * paragraph the cards belong to. The compact sheet keeps it because spatial
   * alignment cannot carry that meaning in a list.
   */
  readonly showParagraphLabel?: boolean;
  /** Brings the paragraph that quotes a material into view. */
  readonly onReveal: (line: number) => void;
  /** Positioning and motion supplied by the rail. */
  readonly className?: string;
  /** Vertical placement supplied by the rail. */
  readonly style?: CSSProperties;
}

/**
 * One paragraph's materials on the paper of their own group.
 *
 * The prototype groups a paragraph's heading and its cards inside one quiet
 * outline. Keeping that surface here means the desktop rail and the phone sheet
 * cannot drift into two material languages.
 *
 * @param props - Component props.
 * @returns The rendered paragraph group.
 */
const MaterialGroup = ({
  paragraph,
  line,
  items,
  evidenceKeys = [],
  firstOrdinal,
  stale = false,
  active = false,
  showParagraphLabel = true,
  onReveal,
  className = '',
  style,
}: MaterialGroupProps) => (
  <section
    data-material-group
    data-reference-line={line}
    data-active={active ? 'true' : undefined}
    aria-label={`第 ${String(paragraph ?? '?')} 段`}
    className={`${
      showParagraphLabel
        ? `rounded-[var(--app-panel-radius)] border bg-bg-content p-2 ${
            active ? 'border-border-default' : 'border-border-panel'
          }`
        : ''
    } ${className}`}
    style={{
      ...style,
      height: style?.height ?? materialGroupHeight(items, showParagraphLabel),
    }}
  >
    {showParagraphLabel && (
      <div className="flex h-6 items-center justify-between gap-2 pb-1 text-caption">
        <h3
          className={`font-medium ${
            active ? 'text-brand-text' : 'text-text-secondary'
          }`}
        >
          第 {paragraph ?? '?'} 段
        </h3>
        <span className="tabular-nums text-text-disabled">
          {items.length} 份材料
        </span>
      </div>
    )}
    <ul className="flex flex-col gap-1">
      {items.map((item, index) => (
        <li key={`${item.kind}:${item.id}:${String(index)}`}>
          <MaterialCard
            item={item}
            evidenceKey={evidenceKeys[index]}
            ordinal={firstOrdinal + index}
            surface={showParagraphLabel ? 'panel' : 'annotation'}
            stale={stale}
            onReveal={onReveal}
          />
        </li>
      ))}
    </ul>
  </section>
);

export default MaterialGroup;
