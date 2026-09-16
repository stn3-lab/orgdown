/**
 * The section a line belongs to (`F-OI-001` US-OI-001.6).
 *
 * A subtree export is "the thing the cursor is inside, taken out whole". The
 * answer already exists in the structural parser — a heading's `subtreeEnd` is
 * exactly where its section stops — so this module only has to pick the right
 * heading and hand back its lines. Nothing here re-parses or re-serialises:
 * the exported section is the user's own text, byte for byte (ADR-0002).
 */

import { parseOrgDocument } from './document.ts';

/** One section: a headline and everything under it, up to the next sibling. */
export interface OrgSubtree {
  /** Heading depth: the number of leading asterisks. */
  readonly level: number;
  /** Title with keyword, priority cookie and tags removed. */
  readonly title: string;
  /** Zero-based index of the headline within the content it came from. */
  readonly headingLine: number;
  /** Zero-based, exclusive end of the section. */
  readonly endLine: number;
  /**
   * The section as it was written, headline first.
   *
   * Trailing blank lines are kept: this is a slice of the file, and tidying it
   * is the exporter's business rather than the parser's.
   */
  readonly lines: readonly string[];
}

/**
 * Finds the section a line is inside.
 *
 * The **innermost** heading wins, because that is what "the heading the cursor
 * is in" means: sitting under `** Notes` inside `* Meeting` is a different
 * section from the one above it, and exporting the outer one would take half
 * the document with it.
 *
 * @param content - Whole document or note body.
 * @param lineIndex - Zero-based line to look at, usually the cursor.
 * @returns The section, or `null` when the line is above the first heading.
 */
export const subtreeAt = (content: string, lineIndex: number): OrgSubtree | null => {
  if (lineIndex < 0) {
    return null;
  }

  const document = parseOrgDocument(content);
  // Headings are in document order, so the last one at or above the line is the
  // one the line sits under.
  const enclosing = [...document.headings]
    .reverse()
    .find((heading) => heading.line <= lineIndex);
  if (enclosing === undefined || lineIndex >= enclosing.subtreeEnd) {
    return null;
  }

  return {
    level: enclosing.level,
    title: enclosing.title,
    headingLine: enclosing.line,
    endLine: enclosing.subtreeEnd,
    lines: document.lines.slice(enclosing.line, enclosing.subtreeEnd),
  };
};
