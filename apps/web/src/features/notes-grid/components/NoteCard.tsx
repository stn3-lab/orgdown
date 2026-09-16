import { Link } from 'react-router-dom';
import AttachmentMedia from '@/entities/attachment/ui/AttachmentMedia';
import { statusLabelOf } from '@/entities/note/model/note-status';
import type { NoteCard as NoteCardModel } from '../model/note-card';

interface NoteCardProps {
  /** What to show. */
  readonly card: NoteCardModel;
}

/**
 * A note as a card (`F-OE-005`).
 *
 * The list is for finding a note you already have in mind; this is for seeing
 * what is in the workspace. That is why the cover is a fixed shape and the text
 * is clamped: a feed is scanned, so every card has to be readable at a glance
 * and none of them may grow taller than its neighbours over nothing.
 *
 * A note without a picture still gets a face — its first character on a tinted
 * square — because a gap in a feed reads as a broken note rather than a plain
 * one.
 *
 * @param props - Component props.
 * @returns The rendered card.
 */
const NoteCard = ({ card }: NoteCardProps) => (
  <Link
    to={`/notes/${card.slug}`}
    className="mb-3 block break-inside-avoid overflow-hidden rounded-card bg-bg-subtle shadow-card transition-shadow hover:shadow-overlay"
  >
    <div className="relative aspect-[3/4] w-full overflow-hidden bg-bg-ui">
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center font-content text-4xl font-semibold text-text-disabled/40"
      >
        {card.title.trim().slice(0, 1)}
      </span>
      {card.cover !== null && (
        <div className="absolute inset-0">
          <AttachmentMedia path={card.cover} label={card.title} variant="cover" />
        </div>
      )}
    </div>

    <div className="px-3 py-2.5">
      <h2 className="line-clamp-2 text-body font-medium leading-snug text-text-primary">
        {card.title}
      </h2>
      {card.excerpt !== '' && (
        <p className="mt-1 line-clamp-2 text-small leading-snug text-text-secondary">
          {card.excerpt}
        </p>
      )}
      <div className="mt-2 flex items-center gap-2 text-label text-text-disabled">
        {/*
          A draft and something finished are not the same thing (`ADR-0027`), so
          the card says which it is — when the file says. A note that declares
          nothing wears no chip.
        */}
        {card.status !== null && (
          <span className="shrink-0 rounded-full bg-bg-ui px-1.5 py-0.5 text-text-secondary">
            {statusLabelOf(card.status)}
          </span>
        )}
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
