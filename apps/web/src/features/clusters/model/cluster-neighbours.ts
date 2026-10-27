/**
 * What a node on the workbench points at, and what points back (`ADR-0133`).
 *
 * The board's own text is the canvas (`ADR-0132`); a document *on* the board has
 * links of its own, and the workbench can unfold them — the references an Org
 * document already writes, read from the same link graph everything else uses
 * (`F-OE-009`). Nothing is stored for this and nothing is invented: a neighbour
 * is a document the text names, and taking one writes a reference into the board
 * like any other take (`ADR-0129`).
 *
 * Both directions are offered, because both are how a workbench grows: 它引用的
 * is the source that points at three more sources, 引用它的 is the note that
 * already depends on this one.
 */

import { candidateOf, type GatherCandidate } from './cluster-gather';
import { journalReference, noteReference } from '@orgdown/orgdown-core';

/** One document a node's text names, or one that names it. */
export interface Neighbour {
  /** The shape the gathering row takes, so a take is the same take. */
  readonly candidate: GatherCandidate;
  /** The sentence the link is in, or `''` when nobody can say (`ADR-0061`). */
  readonly context: string;
  /** Address that opens the document. */
  readonly href: string;
  /**
   * The `orgdown://` reference this row points at.
   *
   * It is what the window's one hover-preview layer looks for (`ADR-0056`): a
   * surface gets previews by marking its links, so this list gets the same
   * card every other list in the application does rather than a second idea of
   * what a preview is (`ADR-0138`).
   */
  readonly reference: string;
  /** Whether it is already a node on this canvas. */
  readonly onCanvas: boolean;
}

/**
 * Where a document opens.
 *
 * The same two addresses every other list in the application uses: a note has a
 * page, an entry is opened on the timeline by its id.
 *
 * @param kind - Document family.
 * @param id - Note slug, or entry id.
 * @returns The address.
 */
export const documentHref = (kind: 'note' | 'journal', id: string): string =>
  kind === 'note' ? `/notes/${encodeURIComponent(id)}` : `/?entry=${encodeURIComponent(id)}`;

/**
 * Turns what a document's links named into rows.
 *
 * A document that is already a node keeps its row — "已经在这篇文稿的资料里" is a
 * useful thing to say, and hiding it would look like a link that went nowhere —
 * but it is not offered as something to take.
 *
 * @param found - Documents the link graph reached, in the order it found them.
 * @param onCanvas - Node keys already on this canvas.
 * @returns One row per document.
 */
export const neighboursOf = (
  found: readonly {
    readonly kind: 'note' | 'journal';
    readonly id: string;
    readonly label: string;
    readonly day: string;
    readonly context: string;
  }[],
  onCanvas: ReadonlySet<string>,
): readonly Neighbour[] =>
  found.map((reference) => {
    const candidate = candidateOf(reference);
    return {
      candidate,
      context: reference.context,
      href: documentHref(reference.kind, reference.id),
      reference:
        reference.kind === 'note'
          ? noteReference(reference.id)
          : journalReference(reference.id),
      onCanvas: onCanvas.has(candidate.key),
    };
  });

/**
 * The rows a take would write: the neighbours that are not on the canvas yet.
 *
 * @param rows - The rows of one direction.
 * @returns The candidates to take.
 */
export const takable = (rows: readonly Neighbour[]): readonly GatherCandidate[] =>
  rows.flatMap((row) => (row.onCanvas ? [] : [row.candidate]));
