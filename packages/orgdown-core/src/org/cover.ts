/**
 * The picture a document wants a book to open with (`F-OI-001`, `ADR-0199`).
 *
 * A book published as an EPUB opens on something, and until now the only thing
 * this application could offer a reader there was a title page it generated.
 * Org has no keyword for a cover — measured, not assumed: nothing in Org 9.8.7's
 * exporter reads one, the way nothing reads `#+ALIASES:` (`ADR-0196`) — so this
 * is the same kind of extension point: one line an author writes in a document
 * that is still an ordinary Org file to every other program.
 *
 * ```org
 * #+COVER: [[file:journal/attachments/封面.png]]
 * #+COVER: [[file:journal/attachments/封面.png][去年那一本]]
 * #+COVER: "journal/attachments/封面.png"
 * ```
 *
 * The path is read the way every other reference to an attachment is read — the
 * `file:` prefix is dropped and the rest is the workspace path — and the label
 * is what a reader sees when the bytes cannot be read: the link's own
 * description, or the picture's file name, which is exactly the rule a picture
 * inside the text follows (`ADR-0086`).
 */

import { parseInlineLink } from './inline.ts';

/** Matches `#+COVER: value`, indented or not. */
const COVER_KEYWORD = /^\s*#\+COVER:\s*(.*)$/i;

/**
 * Whether a line is a cover declaration, whatever it names.
 *
 * A `#+COVER:` line holds a link, so anything that collects a document's
 * attachments by looking for links would collect the cover twice — once as the
 * cover, once as a picture standing in the text where it does not stand. The
 * spelling lives here so that question has one answer.
 *
 * @param line - One line of Org.
 * @returns True when the line is the keyword.
 */
export const isCoverLine = (line: string): boolean => COVER_KEYWORD.test(line);

/** What a document asks a book to open with. */
export interface DocumentCover {
  /** The attachment's path in the workspace, with `file:` dropped. */
  readonly path: string;
  /** What stands in the picture's place when it cannot be read. */
  readonly label: string;
}

/**
 * Reads a document's cover, if it names one.
 *
 * The first `#+COVER:` line wins: a document says this once, and a second line
 * is not a second answer but a leftover — taking the first keeps the reading
 * deterministic and matches how a title is taken here.
 *
 * An empty value is **not** a cover: `#+COVER:` with nothing after it names no
 * picture, and inventing one (the document's first picture, its title) would be
 * the application deciding what a book looks like.
 *
 * @param text - File contents, or the body of a document.
 * @returns The path and label, or `null` when the text names no cover.
 */
export const readDocumentCover = (text: string): DocumentCover | null => {
  for (const line of text.split('\n')) {
    const match = COVER_KEYWORD.exec(line);
    if (match === null) {
      continue;
    }

    const value = (match[1] as string).trim();
    if (value === '') {
      return null;
    }

    const link = parseInlineLink(value);
    // A bare path, quoted the way `#+INCLUDE:` quotes one, is the other spelling
    // an author writes; anything else — a URL, a sentence — is not a cover.
    const target = (link === null ? unquote(value) : link.target).trim();
    const path = (target.startsWith('file:') ? target.slice('file:'.length) : target).trim();
    if (path === '') {
      return null;
    }

    /*
     * `parseInlineLink` hands back the target itself as the label when the
     * author wrote no description, so "the label is the target" means "there was
     * none" — and then the picture's own name is what a reader would have seen.
     */
    const description = link === null || link.label === link.target ? '' : link.label.trim();
    return {
      path,
      label: description !== '' ? description : fileNameOf(path),
    };
  }

  return null;
};

/** The value without the quotes an author may have wrapped it in. */
const unquote = (value: string): string => value.replace(/^["'“”]+|["'“”]+$/gu, '');

/** The last segment of a path, which is what a reader calls the picture. */
const fileNameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
