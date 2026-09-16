/**
 * A note as a card (`F-OE-005`).
 *
 * The list answers "which note is this"; a card has to answer "what is in it"
 * before it is opened, which means a cover, a few lines of the text, and what
 * the note is about. Everything here is derived from the file on every read:
 * a card is a view, so changing the note changes the card, and there is nothing
 * to keep in step (`ADR-0002`).
 */

import {
  attachmentPathsIn,
  extractTagTokens,
  mediaKindOf,
  type Note,
  type NoteStatus,
} from '@orgdown/orgdown-core';
import { cutPreview, readableText } from '@/shared/lib/text/preview';

/** How many tags a card shows before it stops being a title with tags. */
const TAG_LIMIT = 3;

/** A note, ready to render. */
export interface NoteCard {
  readonly slug: string;
  readonly title: string;
  /** Workspace-relative path of the first image in the note, or `null`. */
  readonly cover: string | null;
  /** The beginning of the note as plain text, without Org markup. */
  readonly excerpt: string;
  /** Tags found in the note, in the order the note mentions them. */
  readonly tags: readonly string[];
  /** How far along the document is, or `null` when the file says nothing. */
  readonly status: NoteStatus | null;
  /** Characters of plain text, for the card's footer. */
  readonly length: number;
}

/**
 * Builds the card for a note.
 * @param note - The note.
 * @returns Everything the card renders.
 */
export const noteCardOf = (note: Note): NoteCard => {
  const attachments = attachmentPathsIn(note.body);
  const cover = attachments.find((path) => mediaKindOf(path) === 'image') ?? null;
  /*
   * The one preview rule (`ADR-0144`), and the note's own title is skipped
   * because the card prints it directly above: a card that opened with its title
   * again would say the same words twice in four lines of space.
   */
  const text = readableText(note.body, note.title);
  // In the order the note mentions them: the first tag is usually the one the
  // note is about, and a sorted list would hide that.
  const tags = [...new Set(extractTagTokens(note.body).map((token) => token.name))];

  return {
    slug: note.slug,
    title: note.title,
    cover,
    excerpt: cutPreview(text),
    tags: tags.slice(0, TAG_LIMIT),
    status: note.status,
    length: text.replace(/\s/g, '').length,
  };
};
