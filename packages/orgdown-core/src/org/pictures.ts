/**
 * The pictures a document's own text points at (`F-OE-008` US5, `ADR-0251`).
 *
 * A workbench holds an image the same way it holds a note: **by writing the
 * reference** (`ADR-0132` — the canvas cannot show something the document does
 * not say). The link is `[[file:…]]`, the shape this product already uses for an
 * attachment everywhere else, so a picture on a board is ordinary Org that Emacs
 * reads too.
 *
 * Only **images**. A recording or a PDF written the same way is material as
 * well, but a card that draws one is a different card: a whiteboard whose cards
 * are a mix of pictures, players and documents is one nobody reads at a glance,
 * and each of those wants its own decision about what it shows.
 */

import { parseInlineLink } from './inline.ts';
import { mediaKindOf } from '../journal/attachments.ts';

/** One picture a document points at. */
export interface DocumentPicture {
  /** Workspace-relative path, with `file:` dropped and nothing else changed. */
  readonly path: string;
  /**
   * What to call it.
   *
   * The link's own label when it wrote one — that is the user's word for the
   * picture, while the stored name is often a UUID (`ADR-0012` §6) — and
   * otherwise the file's name.
   */
  readonly label: string;
  /** Zero-based line the link is on, which is what a board files it by. */
  readonly line: number;
}

/** The file name in a path, which is the last thing after a slash. */
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

/**
 * Every picture a document's text points at, in the order they appear.
 *
 * A link written twice is one picture, at the line the first one is on: the same
 * rule the canvas applies to a document (`ADR-0130` — a mention is not a second
 * card).
 *
 * @param text - The document.
 * @returns The pictures, without duplicates.
 */
export const picturesInText = (text: string): readonly DocumentPicture[] => {
  const seen = new Set<string>();
  const pictures: DocumentPicture[] = [];

  text.split('\n').forEach((line, index) => {
    for (const match of line.matchAll(/\[\[[^\]]+\](?:\[[^\]]*\])?\]/gu)) {
      const link = parseInlineLink(match[0]);
      if (link === null || !link.target.startsWith('file:')) {
        continue;
      }
      const path = link.target.slice('file:'.length).trim();
      if (path === '' || mediaKindOf(path) !== 'image' || seen.has(path)) {
        continue;
      }
      seen.add(path);
      pictures.push({
        path,
        label: link.label === link.target ? nameOf(path) : link.label,
        line: index,
      });
    }
  });

  return pictures;
};
