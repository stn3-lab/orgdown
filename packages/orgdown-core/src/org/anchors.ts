/**
 * Addressable sections (`F-OE-009`).
 *
 * A reference to a note points at the whole note. A reference to
 * `orgdown://note/reading#interval-repetition` points at one heading inside it,
 * which is the difference between "see that note" and "see that thing you said
 * in it" — and the second is what people actually mean.
 *
 * The anchor is derived from the heading, so a plain hand-written Org file has
 * sections to link to without anyone assigning ids first. A `CUSTOM_ID:` wins
 * when it is there, because that is the user saying what this section is called.
 */

import { namedBlocks } from './blocks.ts';
import { parseOrgDocument } from './document.ts';
import type { OrgHeading } from './document.ts';

/** One section, and the anchor that names it. */
export interface HeadingAnchor {
  /** The anchor written after `#` in a reference. */
  readonly anchor: string;
  /** Heading title, without its keyword, priority cookie or tags. */
  readonly title: string;
  /** Heading depth, as the number of asterisks. */
  readonly level: number;
  /** Zero-based index of the headline. */
  readonly line: number;
  /**
   * Whether the anchor came from a `CUSTOM_ID:` the user wrote.
   *
   * Kept because an authored name is a promise: renaming the heading does not
   * move an explicit anchor, and a reference that keeps working is the point of
   * writing one down.
   */
  readonly explicit: boolean;
}

/**
 * The facts needed to name a heading without re-reading its document.
 *
 * The editor already keeps heading line ranges in one structural field. Asking
 * it for a second parse just to turn those headings into anchors would make the
 * outline a second reader of the same file. This shape is intentionally the
 * smallest one that can answer the naming question.
 */
export interface HeadingIdentity {
  /** Heading title, without Org's task, priority and tag syntax. */
  readonly title: string;
  /** Heading depth, as the number of asterisks. */
  readonly level: number;
  /** Zero-based source line. */
  readonly line: number;
  /** A `CUSTOM_ID` written in the heading's property drawer, if any. */
  readonly customId?: string | null;
}

/**
 * Somewhere inside a document that a reference can land on.
 *
 * Headings and named blocks share one list because they share one namespace
 * (`ADR-0018`): a reference asks "where in this document", and a second
 * namespace would mean the syntax having to say which one it meant.
 */
export interface DocumentAnchor {
  /** The anchor written after `#` in a reference. */
  readonly anchor: string;
  /** What the anchor names, for a picker: the heading or the block's first line. */
  readonly title: string;
  /**
   * Heading depth, for indenting a picker; `null` for a named block.
   *
   * A block has no depth of its own — it belongs to the section above it, and
   * the picker can say so without this type pretending a paragraph is a
   * heading.
   */
  readonly level: number | null;
  /** Zero-based index of the line a reader is sent to. */
  readonly line: number;
  /** Whether the anchor is a heading or a named block. */
  readonly kind: 'heading' | 'block';
  /** Whether the name was written by the user rather than derived from a title. */
  readonly explicit: boolean;
}

/**
 * Turns a heading title into an anchor.
 *
 * The same rules as a note slug, so the two kinds of name in the workspace look
 * like they came from the same place: lowercase, spaces become dashes, and
 * everything that is not a letter, a digit or a joining character is dropped —
 * which keeps Chinese titles readable instead of transliterating them.
 *
 * @param title - Heading title.
 * @returns The anchor, or `''` when nothing usable is left.
 */
export const anchorOfTitle = (title: string): string =>
  title
    .trim()
    .toLowerCase()
    .replace(/[\s/\\]+/g, '-')
    .replace(/[^\p{L}\p{N}._-]+/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');

/** The `CUSTOM_ID` a heading carries, if any. */
const customIdOf = (heading: OrgHeading): string | null => {
  for (const [key, value] of heading.properties) {
    if (key.toUpperCase() === 'CUSTOM_ID' && value.trim() !== '') {
      return value.trim();
    }
  }
  return null;
};

/**
 * Names already-read headings.
 *
 * This is the one implementation of anchor numbering. `headingAnchors` parses
 * a string and delegates here; the editor supplies the headings it already
 * has, so both surfaces cannot disagree about which duplicate gets `-2`.
 *
 * @param headings - Heading identities in document order.
 * @returns The sections with their anchors, in document order.
 */
export const headingAnchorsFromIdentities = (
  headings: readonly HeadingIdentity[],
): readonly HeadingAnchor[] => {
  const used = new Map<string, number>();

  return headings.map((heading) => {
    const authored = heading.customId?.trim() ?? '';
    if (authored !== '') {
      return {
        anchor: authored,
        title: heading.title,
        level: heading.level,
        line: heading.line,
        explicit: true,
      };
    }

    // An empty title still needs an address: the line number is the only thing
    // about it that is stable.
    const base = anchorOfTitle(heading.title) || `section-${heading.line + 1}`;
    const seen = (used.get(base) ?? 0) + 1;
    used.set(base, seen);

    return {
      anchor: seen === 1 ? base : `${base}-${seen}`,
      title: heading.title,
      level: heading.level,
      line: heading.line,
      explicit: false,
    };
  });
};

/**
 * Lists the sections of a document, in order.
 *
 * Two headings with the same title would otherwise share one anchor, and the
 * second would be unreachable; the later ones are numbered instead. The result
 * is stable for a given document, which is what makes it testable.
 *
 * @param content - Whole document or note body.
 * @returns The sections, in document order.
 */
export const headingAnchors = (content: string): readonly HeadingAnchor[] => {
  return headingAnchorsFromIdentities(
    parseOrgDocument(content).headings.map((heading) => ({
      title: heading.title,
      level: heading.level,
      line: heading.line,
      customId: customIdOf(heading),
    })),
  );
};

/**
 * Finds the section an anchor names.
 * @param content - Whole document or note body.
 * @param anchor - Anchor from a reference.
 * @returns The section, or `null` when the document has no such heading.
 */
export const findHeadingByAnchor = (content: string, anchor: string): HeadingAnchor | null =>
  headingAnchors(content).find((heading) => heading.anchor === anchor) ?? null;

/**
 * Lists everything inside a document that a reference can land on, in order.
 *
 * @param content - Whole document or note body.
 * @returns Headings and named blocks, by line.
 */
export const documentAnchors = (content: string): readonly DocumentAnchor[] => {
  const headings: readonly DocumentAnchor[] = headingAnchors(content).map((heading) => ({
    anchor: heading.anchor,
    title: heading.title,
    level: heading.level,
    line: heading.line,
    kind: 'heading',
    explicit: heading.explicit,
  }));

  const blocks: readonly DocumentAnchor[] = namedBlocks(content).map((block) => ({
    anchor: block.name,
    title: block.title,
    level: null,
    // The block itself, not the keyword above it: the keyword is how the name
    // is written, and the paragraph is what the reader came for.
    line: block.contentLine,
    kind: 'block',
    explicit: true,
  }));

  return [...headings, ...blocks].sort((left, right) => left.line - right.line);
};

/**
 * Finds what an anchor names (`ADR-0018`).
 *
 * The order is the decision: a name someone **wrote** — a `CUSTOM_ID:`, a
 * `#+NAME:` — wins over one we derived from a heading title, and between two
 * written names the earlier line wins. A derived anchor is only reached when no
 * written one matches, which is what keeps "the anchor a person wrote down" a
 * promise rather than a guess.
 *
 * @param content - Whole document or note body.
 * @param anchor - Anchor from a reference.
 * @returns The line to land on and what to call it, or `null`.
 */
export const resolveAnchor = (
  content: string,
  anchor: string,
): { readonly line: number; readonly title: string } | null => {
  const wanted = anchor.trim();
  if (wanted === '') {
    return null;
  }

  // Anchors are labels a person types, so they are matched the way a name is:
  // ignoring case, and ignoring the spaces around what they typed.
  const needle = wanted.toLowerCase();
  const candidates = documentAnchors(content).filter(
    (candidate) => candidate.anchor.trim().toLowerCase() === needle,
  );
  const written = candidates.filter((candidate) => candidate.explicit);
  const [found] = written.length > 0 ? written : candidates;

  return found === undefined ? null : { line: found.line, title: found.title };
};
