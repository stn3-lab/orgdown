/**
 * A note's own table of contents (`F-OE-004`, `F-OE-005`).
 *
 * A long note is read by jumping, not by scrolling: the headings are already an
 * outline — the file says so — and the only question is whether the app shows it.
 *
 * The entries are the anchors the reference system already uses (`F-OE-009`), so
 * an outline is also a set of addresses: clicking one is the same act as
 * following a link to that section.
 */

import { headingAnchors } from '@orgdown/orgdown-core';

/** One section, as the outline lists it. */
export interface OutlineEntry {
  /** Anchor that names the section, as a reference would carry it. */
  readonly anchor: string;
  /** Heading title. */
  readonly title: string;
  /** Heading depth, for indentation. */
  readonly level: number;
  /**
   * Zero-based line the heading is written on.
   *
   * The address an anchor gives is for a *destination*; a line is what an
   * editor needs, because the caret is a position in a document and the section
   * it is in is the last heading above it (`ADR-0060`).
   */
  readonly line: number;
}

/**
 * Below this many headings an outline is furniture rather than navigation.
 *
 * A two-section note is read in one screen; a list of its headings would take
 * up the space it is meant to save.
 */
export const OUTLINE_MINIMUM = 3;

/**
 * How much writing makes a directory worth keeping on screen.
 *
 * A short note with two or three headings can be read in one glance. Once the
 * text itself is long enough to scroll, the directory becomes navigation rather
 * than furniture even when the heading count is modest.
 */
export const OUTLINE_CHARACTER_MINIMUM = 1200;

/**
 * Builds the outline of a document.
 *
 * A heading with no title is left out: an anchor is still generated for it (a
 * reference has to point somewhere), but a row that says nothing is not
 * navigation.
 *
 * @param content - Note body.
 * @returns The sections, in document order.
 */
export const outlineOf = (content: string): readonly OutlineEntry[] =>
  headingAnchors(content)
    .filter((heading) => heading.title !== '')
    .map((heading) => ({
      anchor: heading.anchor,
      title: heading.title,
      level: heading.level,
      line: heading.line,
    }));

/**
 * Whether a note is large enough to need a directory.
 *
 * Heading count and text length answer different questions: many short sections
 * are a map, while a long note with few headings is still a place the reader can
 * get lost in. Either is enough to show the left-hand directory.
 *
 * @param entries - The note's outline.
 * @param content - The note's text.
 * @returns Whether the outline earns a place on screen.
 */
export const shouldShowOutline = (
  entries: readonly OutlineEntry[],
  content: string,
): boolean =>
  entries.length >= OUTLINE_MINIMUM ||
  content.replace(/\s/gu, '').length >= OUTLINE_CHARACTER_MINIMUM;

/**
 * The section a line belongs to.
 *
 * The last heading at or above the line: everything under a heading is that
 * heading's section until the next one starts. A line before the first heading
 * belongs to no section, which is what a document's opening paragraph is.
 *
 * @param entries - The outline, in document order.
 * @param line - Zero-based line to place.
 * @returns The section, or `null` above the first heading.
 */
export const sectionAt = (
  entries: readonly OutlineEntry[],
  line: number,
): OutlineEntry | null => {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((entries[middle]?.line ?? Number.POSITIVE_INFINITY) <= line) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low === 0 ? null : (entries[low - 1] ?? null);
};

/**
 * The section visually owning the centre of a scrollport.
 *
 * Caret tracking answers "where am I writing"; this answers "what am I
 * looking at". The last heading at or above the viewport centre is the section
 * the reader is inside, even while the caret stays somewhere else.
 *
 * @param entries - The outline, in document order.
 * @param lineTop - Viewport-space top of a line, or `null` when it is not laid out.
 * @param viewportTop - Top edge of the scrollport.
 * @param viewportHeight - Height of the scrollport.
 * @returns The visually active section, or `null` above the first heading.
 */
export const sectionAtViewport = (
  entries: readonly OutlineEntry[],
  lineTop: (line: number) => number | null,
  viewportTop: number,
  viewportHeight: number,
): OutlineEntry | null => {
  const centre = viewportTop + viewportHeight / 2;
  let found: OutlineEntry | null = null;
  for (const entry of entries) {
    const top = lineTop(entry.line);
    if (top === null) {
      continue;
    }
    if (top >= centre) {
      break;
    }
    found = entry;
  }
  return found === null ? null : sectionAt(entries, found.line);
};

/**
 * The zero-based line a caret is on.
 *
 * The editor reports a position, and a section is a line: counting the newlines
 * before the caret is the whole conversion, and doing it here keeps the page
 * from doing string surgery of its own.
 *
 * @param text - The document.
 * @param caret - Caret offset.
 * @returns Zero-based line index.
 */
export const lineOfCaret = (text: string, caret: number): number => {
  const upTo = text.slice(0, Math.max(0, Math.min(caret, text.length)));
  return upTo.split('\n').length - 1;
};

/**
 * The offset a line starts at.
 *
 * The other half of {@link lineOfCaret}: an outline entry knows which line a
 * section begins on, and a caret is an offset. Newline per line, counted the
 * same way in both directions.
 *
 * @param text - The document.
 * @param line - Zero-based line index.
 * @returns Caret offset of the line's first character.
 */
export const offsetOfLine = (text: string, line: number): number => {
  const lines = text.split('\n');
  let offset = 0;
  for (let index = 0; index < Math.min(Math.max(line, 0), lines.length); index += 1) {
    offset += (lines[index] ?? '').length + 1;
  }
  return offset;
};

/**
 * One section as a row in the tree, with the sections written inside it.
 *
 * The entries of an outline are a document order; what both surfaces draw is a
 * shape. Nesting is that shape, and it is what makes a heading of level 4 read
 * as *inside* its level-1 parent instead of as a row indented three steps
 * (`ADR-0069`).
 */
export interface OutlineNode {
  /** The section this row stands for. */
  readonly entry: OutlineEntry;
  /** The sections written under it, in document order. */
  readonly children: readonly OutlineNode[];
}

/** A node being built: the shape a tree is assembled out of, children mutable. */
interface OutlineBranch {
  readonly entry: OutlineEntry;
  readonly children: OutlineBranch[];
}

/**
 * Builds the outline as a tree.
 *
 * A heading belongs to the nearest heading above it that is *shallower* — the
 * same rule the parser uses for a subtree, applied to a list that already came
 * in document order, so one pass with a stack is the whole algorithm.
 *
 * Levels may skip (`*` straight to `***`). The tree nests by **containment**,
 * not by counting stars: a level-3 heading written under a level-1 heading is
 * one step in, because it *is* inside it. Indenting by the difference in stars
 * would draw a level for a section that does not exist.
 *
 * @param entries - The outline, in document order.
 * @returns The top-level sections, each with its own.
 */
export const outlineTree = (entries: readonly OutlineEntry[]): readonly OutlineNode[] => {
  const roots: OutlineBranch[] = [];
  const open: OutlineBranch[] = [];

  for (const entry of entries) {
    while (open.length > 0 && (open[open.length - 1]?.entry.level ?? 0) >= entry.level) {
      open.pop();
    }
    const branch: OutlineBranch = { entry, children: [] };
    const parent = open[open.length - 1];
    if (parent === undefined) {
      roots.push(branch);
    } else {
      parent.children.push(branch);
    }
    open.push(branch);
  }

  const freeze = (branches: readonly OutlineBranch[]): readonly OutlineNode[] =>
    branches.map((branch) => ({ entry: branch.entry, children: freeze(branch.children) }));
  return freeze(roots);
};

/**
 * One section as a row of the folded rail (`ADR-0078`).
 *
 * The rail is the outline with the width taken away: it has room for a mark per
 * section and nothing else, so what a row keeps is *where it is* rather than
 * what it says.
 */
export interface OutlineRow {
  /** The section this row stands for. */
  readonly entry: OutlineEntry;
  /** How many sections contain it, zero for a top-level section. */
  readonly depth: number;
}

/**
 * The outline as rows with their depth, in document order.
 *
 * The same tree the pane draws, flattened: a rail a few pixels wide cannot
 * indent an indent, so the depth travels as a number and the rail's own drawing
 * decides how to spend it — the tick for a deep section is shorter, which is the
 * one dimension a narrow column has (`ADR-0078`).
 *
 * @param entries - The outline, in document order.
 * @returns Every section with its depth, parents before children.
 */
export const outlineRows = (entries: readonly OutlineEntry[]): readonly OutlineRow[] => {
  const walk = (nodes: readonly OutlineNode[], depth: number): OutlineRow[] =>
    nodes.flatMap((node) => [
      { entry: node.entry, depth },
      ...walk(node.children, depth + 1),
    ]);
  return walk(outlineTree(entries), 0);
};
