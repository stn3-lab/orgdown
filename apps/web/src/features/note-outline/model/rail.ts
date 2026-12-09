/**
 * The folded outline drawn as a map of the document (`ADR-0092`, `ADR-0108`).
 *
 * A folded outline has no room for words, so what it must answer is "where in
 * this document is each section" — and a column of evenly stacked ticks answers
 * the opposite question: it says every section is as far from the last as every
 * other one, which is a fact about how many sections there are, not about the
 * note. Both editors that fold a rail draw the *place* instead: VS Code's minimap
 * is "a high-level overview of your source code … useful for quick navigation"
 * whose shaded area can be dragged (R63), and its overview ruler renders marks at
 * the position they occupy in the file (R64).
 *
 * So a **mark** here is placed by the line its section is written on, over the lines
 * of the whole note. Two things follow, and both are the point:
 *
 * * a heading near the end of a note is drawn near the foot of the rail, so the
 *   rail mirrors the document the way a minimap does;
 * * a stretch of writing with no headings in it is visibly empty, which is how a
 *   reader sees that a section is long before opening it.
 *
 * Marks that land closer together than a lane are pushed apart rather than
 * drawn on top of each other: a target too small to hit is not navigation, and
 * the rule for how far apart they must be is the same one the timeline's ruler
 * uses for its graduations — a lane, magnified by the pointer when the pointer
 * is on it (`shared/lib/ruler/dock-scale.ts`).
 *
 * A mark is only half of the map. A minimap of a file draws the file, not its
 * symbols (R63), and a rail of marks alone said nothing about the forty lines
 * between two headings — so a **block** is placed the same way, one per run of
 * consecutive written lines, as long as the run is (`railBlocks`). Both layers
 * read the same band through the same arithmetic, so they cannot drift apart.
 */

import { outlineRows, type OutlineEntry, type OutlineRow } from './outline';

/** How long a top-level mark is drawn. */
const MARK_LENGTH = 22;

/** How much one step of depth takes off it. */
const MARK_STEP = 5;

/**
 * The shortest a mark is drawn.
 *
 * A floor rather than a proportional shrink because the failure being avoided is
 * a section that is drawn as *nothing*: `apps/web/src/test-fixtures/corpus` writes
 * eight levels down, and a mark that has become invisible is a section that
 * cannot be reached (`ADR-0069` fixed the same failure in the pane).
 */
const MARK_FLOOR = 8;

/**
 * How thick a top-level mark is drawn.
 *
 * Length alone is a poor channel in a column this narrow: five pixels of
 * difference between two levels is a difference a reader has to measure. Width
 * is the second channel — Google's own navigation rail changed the opposite way
 * for the same reason, from "icon color, weight, and fill" to a pill behind the
 * item (R67) — and here it is thickness, because the rail's length is already
 * spent on depth.
 */
const MARK_THICKNESS = 4;

/**
 * How close two marks may be drawn, in pixels.
 *
 * This is the rail's lane: the height of the box a pointer has to land in. Two
 * sections written on adjacent lines are two sections a reader may want to
 * choose between, so the drawing separates them by a lane even though the
 * document does not.
 */
export const MARK_LANE = 14;

/** How wide a block of writing is drawn, in pixels. */
export const BLOCK_WIDTH = 6;

/** How far a block sits from the rail's spine before nesting moves it further. */
export const BLOCK_GAP = 3;

/** How far one level of nesting moves a block to the side, in pixels. */
export const BLOCK_INDENT = 3;

/** The deepest level the blocks' indent follows; past it the map stops stepping. */
export const BLOCK_MAX_INDENT = 4;

/**
 * How short a block of writing may be drawn.
 *
 * A paragraph is a line in a long note, and a line that is drawn as nothing is a
 * paragraph the rail says is not there.
 */
export const BLOCK_MIN_HEIGHT = 3;

/** One section as the rail draws it. */
export interface RailMark {
  /** The section this mark stands for. */
  readonly entry: OutlineEntry;
  /** How many sections contain it, zero for a top-level section. */
  readonly depth: number;
  /**
   * How many lines of the note the section covers, its own heading included.
   *
   * A mark says where a section starts; this is the half a rail cannot draw, and
   * the half a reader wants before jumping: two sections an inch apart on the
   * rail are a paragraph and a chapter if one of them is a hundred lines long.
   */
  readonly lines: number;
  /** Where the mark is centred, in pixels from the top of the rail's band. */
  readonly at: number;
}

/**
 * One run of writing, as the rail's map draws it (`ADR-0108`).
 *
 * The marks say where the sections are; this says where the *writing* is. A
 * document of five headings and forty lines was, on the rail, five ticks and
 * forty lines of nothing: the rail knew where every section began and nothing
 * about the text between them. A run of consecutive written lines is drawn as a
 * block of its own length instead, which is what a minimap is — VS Code's is "a
 * high-level overview of your source code" (R63) whose shape is the file's own
 * lines, and the rail is the same idea at the level a heading is.
 */
export interface RailBlock {
  /** Zero-based line the run starts on. */
  readonly line: number;
  /** How many lines the run covers. */
  readonly lines: number;
  /** How many sections contain the run, zero for the note's own opening text. */
  readonly depth: number;
  /** Where the block's top is, in pixels from the top of the band. */
  readonly at: number;
  /** How tall the block is drawn, in pixels. */
  readonly height: number;
  /** How far the block is drawn from the rail's spine, in pixels. */
  readonly offset: number;
}

/**
 * How long the mark for a section is drawn.
 *
 * Depth is spent on the one dimension a narrow column has: the deeper a section
 * is written, the shorter its mark (`ADR-0078`).
 *
 * @param depth - How many sections contain this one.
 * @returns The mark's length in pixels.
 */
export const markLength = (depth: number): number =>
  Math.max(MARK_FLOOR, MARK_LENGTH - depth * MARK_STEP);

/**
 * How thick the mark for a section is drawn.
 *
 * @param depth - How many sections contain this one.
 * @returns The mark's thickness in pixels.
 */
export const markThickness = (depth: number): number =>
  Math.max(MARK_THICKNESS - 2, MARK_THICKNESS - depth);

/**
 * How many lines a note is written in.
 *
 * A line is a position on the rail, so the count of them is what turns a
 * section's line into a place (`ADR-0092`).
 *
 * @param text - The note's own text.
 * @returns The line count, one or more.
 */
export const railLines = (text: string): number => text.split('\n').length;

/**
 * Where a line is drawn on the rail.
 *
 * The first line is the head of the band and the last is its foot, which is what
 * makes the rail a picture of the document rather than of the list of headings.
 *
 * @param line - Zero-based line.
 * @param totalLines - How many lines the note has.
 * @param height - Height of the band, in pixels.
 * @returns The position, in pixels from the top of the band.
 */
const placeAt = (line: number, totalLines: number, height: number): number => {
  const lastLine = Math.max(1, totalLines - 1);
  return (Math.min(Math.max(line, 0), lastLine) / lastLine) * height;
};

/**
 * Keeps a run of positions in order, at least a lane apart, inside a band.
 *
 * The document decides where the marks want to be; this decides where they can
 * be drawn. Pushing forward and then back is enough for both directions: the
 * forward pass clears the collisions above, and the backward pass — needed only
 * when the run has been pushed past the foot — brings the whole run back up
 * without re-colliding anything.
 *
 * @param positions - Wanted positions, in document order.
 * @param height - Height of the band, in pixels.
 * @param lane - The closest two marks may be drawn.
 * @returns Positions in the same order, all inside the band.
 */
const spread = (positions: readonly number[], height: number, lane: number): readonly number[] => {
  const last = positions.length - 1;
  if (last < 1) {
    return positions.map((position) => Math.min(Math.max(position, 0), height));
  }

  /*
   * More marks than lanes is a real case — a note may be mostly headings — and
   * the answer is to keep every section reachable rather than to keep the lane:
   * the run is squeezed evenly so it still fits, and the rail gets dense, which
   * is what a document of forty short sections looks like.
   */
  const gap = Math.min(lane, height / last);
  const drawn = [...positions];

  for (let index = 1; index <= last; index += 1) {
    drawn[index] = Math.max(drawn[index] ?? 0, (drawn[index - 1] ?? 0) + gap);
  }
  if ((drawn[last] ?? 0) > height) {
    drawn[last] = height;
    for (let index = last - 1; index >= 0; index -= 1) {
      drawn[index] = Math.min(drawn[index] ?? 0, (drawn[index + 1] ?? 0) - gap);
    }
  }
  return drawn.map((position) => Math.min(Math.max(position, 0), height));
};

/**
 * Lays the folded outline out over the height of the rail.
 *
 * @param entries - The outline, in document order.
 * @param totalLines - How many lines the note has, one or more.
 * @param height - Height of the band the marks may be drawn in, in pixels.
 * @returns The marks, in document order.
 */
export const railMarks = (
  entries: readonly OutlineEntry[],
  totalLines: number,
  height: number,
): readonly RailMark[] => {
  const rows = outlineRows(entries);
  if (rows.length === 0 || height <= 0) {
    return [];
  }

  /*
   * A line is a position: the last line is the foot of the rail and the first is
   * its head. A note of one line has nowhere to put anything but the head, which
   * is why the divisor has a floor.
   */
  const place = (line: number): number => placeAt(line, totalLines, height);

  const at = spread(
    rows.map((row) => place(row.entry.line)),
    height,
    MARK_LANE,
  );
  return rows.map((row, index) => ({
    entry: row.entry,
    depth: row.depth,
    lines: linesOf(rows, index, totalLines),
    at: at[index] ?? 0,
  }));
};

/**
 * The note's writing, as blocks the rail can draw (`ADR-0108`).
 *
 * A block is a run of consecutive written lines: a blank line ends one, a
 * heading is not one (the heading is a mark), and a line inside a section is
 * drawn a little further from the spine for each section it is inside. Nothing
 * is rendered at reading size — the block is a length, not a glyph — which is
 * what keeps this a map of the document rather than a second renderer of it.
 *
 * @param text - The note's own text.
 * @param entries - The outline, in document order.
 * @param height - Height of the band the blocks may be drawn in, in pixels.
 * @returns The blocks, in document order.
 */
export const railBlocks = (
  text: string,
  entries: readonly OutlineEntry[],
  height: number,
): readonly RailBlock[] => {
  if (height <= 0) {
    return [];
  }

  const lines = text.split('\n');
  const totalLines = lines.length;
  const depths = new Map(outlineRows(entries).map((row) => [row.entry.line, row.depth]));
  const blocks: RailBlock[] = [];
  let open: { readonly first: number; readonly depth: number } | null = null;

  /** Draws the run that is open, if any, as a block ending on the given line. */
  const close = (last: number): void => {
    if (open === null) {
      return;
    }
    const at = placeAt(open.first, totalLines, height);
    const foot = placeAt(last + 1, totalLines, height);
    blocks.push({
      line: open.first,
      lines: last - open.first + 1,
      depth: open.depth,
      at,
      height: Math.max(BLOCK_MIN_HEIGHT, foot - at),
      offset: BLOCK_GAP + Math.min(open.depth, BLOCK_MAX_INDENT) * BLOCK_INDENT,
    });
    open = null;
  };

  /*
   * The depth a line is written at is the depth of the last heading above it, so
   * one pass over the lines is the whole walk: the map is the file read in order,
   * not a tree walked twice.
   */
  let depth = 0;
  for (let line = 0; line < lines.length; line += 1) {
    const heading = depths.get(line);
    if (heading !== undefined) {
      close(line - 1);
      depth = heading;
      continue;
    }
    if ((lines[line] ?? '').trim() === '') {
      close(line - 1);
      continue;
    }
    if (open === null || open.depth !== depth) {
      close(line - 1);
      open = { first: line, depth };
    }
  }
  close(lines.length - 1);
  return blocks;
};

/**
 * How far the preview card moves so that it stays beside the rail.
 *
 * The card is anchored to the mark it describes, and a mark at either end of the
 * document would put half of the card outside the band — over the header at the
 * top, or off the foot of the window. Sliding the card instead of moving the
 * mark is what keeps the rail itself still: the pointer stays on the mark it is
 * on.
 *
 * @param at - The mark's position, in pixels from the top of the band.
 * @param band - Height of the band, in pixels.
 * @param card - Height of the card, in pixels.
 * @returns How far the card is translated, in pixels.
 */
export const previewShift = (at: number, band: number, card: number): number => {
  const top = at - card / 2;
  /*
   * A card taller than the rail it describes cannot be kept inside it, so it is
   * centred instead: half of it above the band and half below says the same
   * thing wherever the mark is, which is better than a card that is pinned to
   * one edge and looks like it belongs to a different mark.
   */
  const wanted =
    band <= card ? (band - card) / 2 : Math.min(Math.max(top, 0), band - card);
  return wanted - top;
};

/**
 * How many lines a section covers.
 *
 * The next heading of any depth ends it — a section contains its subsections, so
 * the section a reader is standing in is the one that starts above them — and
 * the last section runs to the end of the note.
 *
 * @param rows - The outline as rows with their depth.
 * @param index - The row's position in document order.
 * @param totalLines - How many lines the note has.
 * @returns The count, never below one.
 */
const linesOf = (rows: readonly OutlineRow[], index: number, totalLines: number): number => {
  const start = rows[index]?.entry.line ?? 0;
  const end = rows[index + 1]?.entry.line ?? Math.max(totalLines, start + 1);
  return Math.max(1, end - start);
};
