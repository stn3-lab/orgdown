import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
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
    disabled ? '按上次保存' : '',
    footnote && !item.hasDefinition ? '定义未找到' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="relative">
      <button
        type="button"
        aria-disabled={disabled}
        aria-label={item.label}
        onClick={() => {
          if (!disabled && item.line !== null) {
            onReveal?.(item.line);
          }
        }}
        data-material-card
        data-material-surface={surface}
        className={`flex w-full flex-col text-left transition-colors aria-disabled:cursor-default ${
          surface === 'annotation'
            ? 'border-b border-border-subtle bg-transparent py-2 pr-7 hover:bg-bg-ui/25'
            : 'rounded-[var(--app-panel-radius)] border border-border-panel bg-panel-surface p-2 pr-7 hover:border-border-default'
        } ${quote === '' ? 'h-[78px]' : 'h-[112px]'}`}
        style={{
          height:
            quote === ''
              ? MATERIAL_CARD_WITHOUT_QUOTE_HEIGHT
              : MATERIAL_CARD_WITH_QUOTE_HEIGHT,
        }}
      >
        <span className="flex h-4 w-full items-center gap-1.5 text-caption text-text-disabled">
          <span className="rounded-full border border-border-subtle px-1.5 py-0.5 text-text-secondary">
            {footnote ? '脚注' : item.kind === 'journal' ? '随记' : '文稿'}
          </span>
          <span className="tabular-nums">{String(ordinal).padStart(2, '0')}</span>
        </span>
        <span className="mt-1.5 block w-full truncate text-label font-medium text-text-primary">
          {item.label}
        </span>
        {quote !== '' && (
          <span className="mt-0.5 line-clamp-2 block w-full text-caption text-text-secondary">
            {quote}
          </span>
        )}
        {footer !== '' && (
          <span className="mt-auto block w-full truncate text-caption text-text-disabled">
            {footer}
          </span>
        )}
      </button>
      {link !== null && (
        <Link
          to={documentHref(link.kind, link.id)}
          aria-label={`打开来源：${link.label}`}
          className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-control text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <ArrowUpRight size={12} strokeWidth={1.7} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
};

export default MaterialCard;
