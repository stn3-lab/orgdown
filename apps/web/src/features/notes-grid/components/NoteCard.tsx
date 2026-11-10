import { Link } from 'react-router-dom';
import { notePath } from '@orgdown/orgdown-core';
import AttachmentMedia from '@/entities/attachment/ui/AttachmentMedia';
import { statusLabelOf } from '@/entities/note/model/note-status';
import { PICKABLE_CARD_CLASS } from '@/shared/components/ui/interaction';
import type { NoteCard as NoteCardModel } from '../model/note-card';

interface NoteCardProps {
  /** What to show. */
  readonly card: NoteCardModel;
}

/**
 * A note as a visual feed entry (`F-OE-005`).
 *
 * The list is for finding a note you already have in mind; this is for seeing
 * what is in the workspace. On the notes index these entries are the content,
 * so each one is its own raised card on the window stage rather than another
 * region inside a work card.
 *
 * @param props - Component props.
 * @returns The rendered feed entry.
 */
const NoteCard = ({ card }: NoteCardProps) => (
  <Link
    to={`/notes/${card.slug}`}
    data-note-surface="card"
    data-interaction-role="pickable-card"
    data-interaction-state="rest"
    className={`${PICKABLE_CARD_CLASS} mb-3 block break-inside-avoid overflow-hidden p-3`}
  >
    {card.cover !== null && (
      <div className="relative mb-3 aspect-[4/3] w-full overflow-hidden rounded-[8px] bg-bg-ui">
        <AttachmentMedia
          path={card.cover}
          relativeTo={notePath(card.slug)}
          label={card.title}
          variant="cover"
        />
      </div>
    )}

    <div>
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 line-clamp-2 font-content-serif text-h2-d font-normal leading-snug text-text-primary">
          {card.title}
        </h2>
        {card.status !== null && (
          <span className="shrink-0 text-label text-text-disabled">
            {statusLabelOf(card.status)}
          </span>
        )}
      </div>
      {card.excerpt !== '' && (
        <p className="mt-1.5 line-clamp-3 text-small leading-relaxed text-text-secondary">
          {card.excerpt}
        </p>
      )}
      <div className="mt-2 flex items-center gap-2 text-label text-text-disabled">
        {card.tags.map((tag) => (
          <span key={tag} className="truncate text-brand-primary">
            #{tag}
          </span>
        ))}
        <span className="ml-auto shrink-0 tabular-nums">{card.length} 字</span>
      </div>
    </div>
  </Link>
);

export default NoteCard;
