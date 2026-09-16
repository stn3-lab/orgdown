/**
 * Which section of a document a material is used in, or filed under
 * (`F-OE-013`, `ADR-0131`, `ADR-0132`).
 *
 * A card on the workbench answers "what is this?"; the question it could not
 * answer is "what is it *for*?" — and the answer is already written down, in an
 * outline. An article uses a source **in a section** (结论, 相关工作, 下一步), and a
 * board files it under one (`* 手上的材料`). Two documents answer, with one rule
 * (`ADR-0132` §6): if the output cites it, that is the section a reader cares
 * about; if only the board holds it, that is where it lives until then.
 *
 * Reading it out of the text keeps the rule this surface has everywhere else
 * (`ADR-0002`): nothing is stored, and the canvas cannot show a section the
 * document does not have.
 *
 * The section of a material is therefore derived twice over, from two facts the
 * document already holds:
 *
 * * the **line** the reference is on (`referencesFrom` reports it, `ADR-0061`),
 *   which says where in the document the sentence that uses the material is;
 * * the **headings**, whose anchors are the addresses the rest of the
 *   application already links to (`ADR-0015`, `?section=…` in `F-OE-009`).
 */

import { headingAnchors, parseOrgDocument } from '@orgdown/orgdown-core';

/** One section of a deliverable, as the workbench reads it. */
export interface DocumentSection {
  /** The anchor a `?section=…` address and a link use. */
  readonly anchor: string;
  /** The heading's title, without its keyword, priority cookie or tags. */
  readonly title: string;
  /** Heading depth, as the number of asterisks. */
  readonly level: number;
  /** Zero-based index of the headline. */
  readonly line: number;
  /**
   * Line index a block added to this section is inserted before.
   *
   * The **end of the heading's subtree**, which is where Org's own capture puts
   * a note aimed at a headline: everything under a heading belongs to the
   * section, so "add it to 相关工作" means after what 相关工作 already says,
   * including its subsections — not before the first of them.
   */
  readonly insertAt: number;
}

/**
 * Lists the sections of a deliverable, in document order.
 *
 * Names come from `headingAnchors`, so a section is called the same thing here
 * as in a reference, in a link, and in the outline: one rule for "where in this
 * document", including the numbering that keeps two identically titled headings
 * apart and the `CUSTOM_ID` a user wrote by hand.
 *
 * @param body - A document's body, as the note repository reads it.
 * @returns The sections, in order; empty for a document with no headings.
 */
export const documentSections = (body: string): readonly DocumentSection[] => {
  const ends = new Map(
    parseOrgDocument(body).headings.map((heading) => [heading.line, heading.subtreeEnd]),
  );

  return headingAnchors(body).map((heading) => ({
    anchor: heading.anchor,
    title: heading.title,
    level: heading.level,
    line: heading.line,
    insertAt: ends.get(heading.line) ?? heading.line + 1,
  }));
};

/**
 * Finds the section a line of the document is written in.
 *
 * The **innermost** enclosing heading — the last one at or above the line — for
 * the reason an outline is read that way: a sentence under 相关工作 › 既有方案 is
 * *in* 既有方案, and saying it is in 相关工作 would be true and useless.
 *
 * A line the document does not have (a reference the index still remembers and
 * the note no longer contains, `ADR-0061`) has no section, and a line above the
 * first heading is the preamble, which is not a section either. Both answer
 * `null`: the card then says nothing rather than pointing at the wrong place.
 *
 * @param sections - The deliverable's sections, in document order.
 * @param line - Zero-based line in the deliverable, or `null` when unknown.
 * @returns The enclosing section, or `null`.
 */
export const sectionAtLine = (
  sections: readonly DocumentSection[],
  line: number | null,
): DocumentSection | null => {
  if (line === null || line < 0) {
    return null;
  }
  let enclosing: DocumentSection | null = null;
  for (const section of sections) {
    if (section.line > line) {
      break;
    }
    enclosing = section;
  }
  return enclosing;
};

/** What a card says about where its material is used (`ADR-0131`). */
export interface MaterialSection {
  /** Anchor of the section, for the address that opens it. */
  readonly anchor: string;
  /** Title of the section, for the card. */
  readonly title: string;
}

/**
 * Narrows a section to what a card draws.
 *
 * The card needs a name and a way in; the depth and the insertion point are the
 * page's business, and a card that carried them would be a card that knows where
 * the document could be written to.
 *
 * @param section - The section a material was found in, or `null`.
 * @returns The part a card shows, or `null`.
 */
export const materialSectionOf = (
  section: DocumentSection | null,
): MaterialSection | null =>
  section === null ? null : { anchor: section.anchor, title: section.title };
