/**
 * Moving a material between the board's sections (`F-OE-013`, `ADR-0139`).
 *
 * A material is on the board because the board's text cites it, and **which
 * section it is filed under is where that line is** — nothing else. So filing is
 * not a property of a card: it is one line of Org moving from one place in the
 * document to another, and the primitives are the ones the editor has always
 * had (`cutRange`, `insertBlockAt`, `ADR-0114`).
 *
 * The line moves **byte for byte**: its own indentation, its label, whatever the
 * user wrote. The application re-indents nothing, because it did not write that
 * line — a hand-written `  - [[…]]` under a heading should come out of the move
 * looking exactly as it went in.
 */

import { cutRange, insertBlockAt, parseOrgDocument } from '@orgdown/orgdown-core';

/**
 * Moves one line to another place in the same document.
 *
 * @param body - The board's whole body.
 * @param from - Zero-based index of the line to move.
 * @param at - Zero-based index to insert before — a section's `insertAt` — or
 *   `null` for the end of the document.
 * @returns The new body, or the body unchanged when there is nothing to move.
 */
export const moveReference = (body: string, from: number, at: number | null): string => {
  const lines = parseOrgDocument(body).lines;
  if (from < 0 || from >= lines.length) {
    return body;
  }

  /*
   * The cut, then the paste. `cutRange` also tidies the gap it leaves: one of
   * the two blank lines goes when a line is taken out from between two
   * paragraphs, so moving a material does not leave the file needing a hand.
   */
  const cut = cutRange(body, { from, to: from });
  if (cut.block === '') {
    return body;
  }

  const remaining = parseOrgDocument(cut.text).lines;
  /*
   * The target was measured in the document *before* the cut, so everything
   * below the removed line has shifted up by one.
   */
  const wanted = at === null ? remaining.length : at > from ? at - 1 : at;
  const next = insertBlockAt(
    remaining,
    Math.max(0, Math.min(wanted, remaining.length)),
    cut.block.split('\n'),
  );
  return next.length === 0 ? '' : `${next.join('\n')}\n`;
};
