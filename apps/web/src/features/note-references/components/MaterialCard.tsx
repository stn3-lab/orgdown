import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import MarginAnnotationCard from '@/shared/components/MarginAnnotationCard';
import { documentHref } from '@/shared/lib/org/document-href';
import {
  MATERIAL_CARD_WITH_QUOTE_HEIGHT,
  MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT,
  materialMeta,
  materialQuote,
} from '../model/material-card';
import {
  isFootnoteMaterial,
  type NoteMaterial,
} from '../model/note-material';

interface MaterialCardProps {
  /** The material this card stands for. */
  readonly item: NoteMaterial;
  /** Identity shared with the visible source mark. */
  readonly evidenceKey?: string | undefined;
  /** Its position in the note's material list. */
  readonly ordinal: number;
  /**
   * Whether the card is a standalone object or a row in a margin annotation.
   *
   * The desktop rail is read as marginalia, so its rows use a rule instead of a
   * second raised surface. The sheet has no spatial connector and keeps the
   * panel treatment so each material remains a distinct tap target.
   */
  readonly surface?: 'panel' | 'annotation';
  /** Whether the index still describes the saved version of the note. */
  readonly stale?: boolean;
  /** Brings the line that quotes this material into view. */
  readonly onReveal?: (line: number) => void;
}

/**
 * One material, as it is read beside the paragraph that quotes it.
 *
 * The card follows the prototype's material row: kind, ordinal, name, the
 * sentence around the link, then its source. The arrow opens the source
 * document; the body reveals the line in this one.
 *
 * @param props - Component props.
 * @returns The rendered material card.
 */
const MaterialCard = ({
  item,
  evidenceKey,
  ordinal,
  surface = 'panel',
  stale = false,
  onReveal,
}: MaterialCardProps) => {
  const quote = materialQuote(item);
  const meta = materialMeta(item);
  const footnote = isFootnoteMaterial(item);
  const link = footnote ? null : item;
  const disabled = link !== null && stale;
  const footer = [
    meta,
    String(ordinal).padStart(2, '0'),
    disabled ? '按上次保存' : '',
    footnote && !item.hasDefinition ? '定义未找到' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div
      data-material-card
      data-material-surface={surface}
      data-reference-line={item.line ?? undefined}
      data-evidence-key={evidenceKey}
      style={{
        height:
          quote === ''
            ? MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT
            : MATERIAL_CARD_WITH_QUOTE_HEIGHT,
      }}
    >
      <MarginAnnotationCard
        kind="reference"
        title={item.label}
        summary={quote}
        meta={footer}
        disabled={disabled}
        activateLabel={item.label}
        onActivate={() => {
          if (!disabled && item.line !== null) {
            onReveal?.(item.line);
          }
        }}
        action={
          link !== null ? (
            <Link
              to={documentHref(link.kind, link.id)}
              aria-label={`打开来源：${link.label}`}
              className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[4px] text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
            >
              <ArrowUpRight size={12} strokeWidth={1.7} aria-hidden="true" />
            </Link>
          ) : undefined
        }
        className={`h-full ${surface === 'panel' ? 'bg-bg-subtle' : ''}`}
      />
    </div>
  );
};

export default MaterialCard;
