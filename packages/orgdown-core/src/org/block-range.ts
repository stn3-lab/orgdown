/**
 * The block a line belongs to, as a range of lines (`F-OE-001`, `F-CI-003`).
 *
 * Moving a block by hand needs the same answer folding and exporting need —
 * *what is the thing at this line* — but it differs in one way: a headline is a
 * block when the pointer is on **the headline**, and the paragraph under that
 * headline is a block when the pointer is on the paragraph. A handle that moved
 * a whole chapter when it was on one of its sentences would be a trap.
 *
 * So the innermost thing that contains the line wins, in this order:
 *
 * 1. a delimited block, a table or a drawer — `#+BEGIN_SRC … #+END_SRC` is one
 *    thing however many lines it holds, and half a code block is not an edit
 *    anybody means;
 * 2. a **headline**, with everything under it down to the next heading of any
 *    depth: that is what a heading is;
 * 3. a **list item** with the lines written under it at a deeper indent — an
 *    item's children travel with it and its siblings do not;
 * 4. the **paragraph** the line is written in, bounded by the structure around
 *    it rather than by the grouping a reader uses (that grouping puts a heading
 *    and the paragraph under it in one run).
 *
 * Everything here is a question about the text, answered from the parsers that
 * already exist ({@link parseOrgDocument}, {@link documentBlocks},
 * {@link listItemOf}), so a drag in the editor and a move anywhere else cannot
 * disagree about what a block is.
 */

import { listItemOf, type LineRange } from './edit.ts';
import { parseOrgDocument } from './document.ts';
import { documentBlocks } from './structure.ts';

export type { LineRange };

/** How wide the indent of a line is, counting a tab as one step. */
const indentWidth = (line: string): number =>
  /^\s*/u.exec(line)?.[0].replace(/\t/gu, '  ').length ?? 0;

/**
 * How far down a list item's children reach.
 *
 * A child is a line indented deeper than the item's marker, and the run of them
 * ends at the first line that is not one: a sibling item, a shallower line, or a
 * blank line with nothing deeper after it. Blank lines **inside** the run stay
 * with it, because an item whose paragraph is broken in two is still one item.
 *
 * @param lines - The document's lines.
 * @param from - The item's own line.
 * @param indent - The item's indent width.
 * @returns The last line of the item.
 */
const endOfItem = (lines: readonly string[], from: number, indent: number): number => {
  let last = from;
  for (let index = from + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (line.trim() === '') {
      const next = lines[index + 1];
      if (next !== undefined && indentWidth(next) > indent) {
        continue;
      }
      break;
    }
    if (indentWidth(line) > indent) {
      last = index;
      continue;
    }
    break;
  }
  return last;
};

/** The line-level facts a block walk needs, read once. */
interface BlockMap {
  /** The document's lines. */
  readonly lines: readonly string[];
  /** `#+BEGIN_…`, table and drawer ranges, by their first line. */
  readonly delimited: ReadonlyMap<number, LineRange>;
  /** Where each headline's section ends, by its line. */
  readonly headings: ReadonlyMap<number, number>;
}

/** Reads the document's structure once for the walks below. */
const readBlocks = (content: string): BlockMap => {
  const document = parseOrgDocument(content);
  return {
    lines: content.split('\n'),
    delimited: new Map(
      documentBlocks(content)
        .filter(
          (block) => block.kind === 'block' || block.kind === 'table' || block.kind === 'drawer',
        )
        .map((block) => [block.start, { from: block.start, to: block.end }]),
    ),
    headings: new Map(document.headings.map((heading) => [heading.line, heading.subtreeEnd])),
  };
};

/** Whether a line is prose: not blank, not a headline, not an item, not delimited. */
const isPlain = (map: BlockMap, index: number): boolean => {
  const text = map.lines[index] ?? '';
  return (
    text.trim() !== '' &&
    !map.headings.has(index) &&
    !map.delimited.has(index) &&
    listItemOf(text) === null
  );
};

/**
 * The list item a continuation line is written under.
 *
 * The nearest item above it that is indented **less** is the only candidate:
 * items do not overlap, so if that one does not reach this line, no other one
 * does either.
 *
 * @param map - The document's structure.
 * @param index - The line to place.
 * @returns The item's range, or `null` when the line is nobody's child.
 */
const owningItem = (map: BlockMap, index: number): LineRange | null => {
  const indent = indentWidth(map.lines[index] ?? '');
  for (let above = index - 1; above >= 0; above -= 1) {
    const line = map.lines[above] ?? '';
    if (listItemOf(line) === null || indentWidth(line) >= indent) {
      continue;
    }
    const to = endOfItem(map.lines, above, indentWidth(line));
    return above <= index && index <= to ? { from: above, to } : null;
  }
  return null;
};

/**
 * The block a line belongs to.
 *
 * @param content - Whole document or note body.
 * @param lineIndex - Zero-based line to look at.
 * @returns The lines of the block, or `null` when the line does not exist.
 */
export const blockRangeAt = (content: string, lineIndex: number): LineRange | null => {
  const map = readBlocks(content);
  if (lineIndex < 0 || lineIndex >= map.lines.length) {
    return null;
  }

  /* A delimited thing first: its lines are only that thing together. */
  for (const range of map.delimited.values()) {
    if (range.from <= lineIndex && lineIndex <= range.to) {
      return range;
    }
  }

  const subtreeEnd = map.headings.get(lineIndex);
  if (subtreeEnd !== undefined) {
    return { from: lineIndex, to: Math.max(lineIndex, subtreeEnd - 1) };
  }

  const line = map.lines[lineIndex] as string;
  const item = listItemOf(line);
  if (item !== null) {
    return { from: lineIndex, to: endOfItem(map.lines, lineIndex, indentWidth(line)) };
  }

  /* A continuation line belongs to the item it is written under. */
  if (line.trim() !== '') {
    const owner = owningItem(map, lineIndex);
    if (owner !== null) {
      return owner;
    }
  }

  /* The paragraph: the run of prose this line is written in. */
  if (!isPlain(map, lineIndex)) {
    return { from: lineIndex, to: lineIndex };
  }
  let from = lineIndex;
  let to = lineIndex;
  while (from > 0 && isPlain(map, from - 1)) {
    from -= 1;
  }
  while (to < map.lines.length - 1 && isPlain(map, to + 1)) {
    to += 1;
  }
  return { from, to };
};

/**
 * The nearest line at or beyond one that has something written on it.
 *
 * A blank line is a block only in the trivial sense that it is a line: nobody
 * selects one meaning to carry it, so an end of a selection that lands on a gap
 * settles on the first line with something on it **towards the other end** — the
 * gap stays where it is, between whatever ends up above and below.
 *
 * @param lines - The document's lines.
 * @param line - The line an end of the selection is on.
 * @param towards - The other end, which decides the direction to look in.
 * @returns The line to measure the block from.
 */
const settled = (lines: readonly string[], line: number, towards: number): number => {
  if ((lines[line] ?? '').trim() !== '') {
    return line;
  }
  const step = towards < line ? -1 : 1;
  for (let index = line + step; index >= 0 && index < lines.length; index += step) {
    if ((lines[index] ?? '').trim() !== '') {
      return index;
    }
  }
  return line;
};

/**
 * The blocks a selection touches (`F-OE-001` US-OE-001.5, `ADR-0114`).
 *
 * A text editor's multi-select is the **selection**: a hand that has picked out
 * three paragraphs has said which blocks it means, and the thing it can carry is
 * the span from the start of the block the selection begins in to the end of the
 * block it ends in. Snapping outward rather than exact means the same sentence
 * selected twice — once from its first word, once from its third — carries the
 * same thing, and a selection inside one block is that block, which is why a bare
 * caret and a selected word behave alike.
 *
 * @param content - Whole document or note body.
 * @param from - Zero-based line one end of the selection is on.
 * @param to - Zero-based line the other end is on, in either order.
 * @returns The lines to carry, or `null` when neither end is a line.
 */
export const blockRangeAround = (
  content: string,
  from: number,
  to: number,
): LineRange | null => {
  const lines = content.split('\n');
  if (lines[from] === undefined || lines[to] === undefined) {
    return null;
  }
  const start = settled(lines, from, to);
  const end = settled(lines, to, from);
  const first = blockRangeAt(content, start);
  const last = blockRangeAt(content, end);
  if (first === null || last === null) {
    return null;
  }
  return {
    from: Math.min(first.from, last.from),
    to: Math.max(first.to, last.to),
  };
};

/**
 * The lines a block handle belongs on: where each innermost block begins.
 *
 * One pass, because the editor asks on every viewport change: a handle is drawn
 * at the start of every block, and a host that looked each line up separately
 * would parse the document once per line. A headline is a start and so is the
 * prose under it — that is the whole point of {@link blockRangeAt} — which is why
 * this walk steps **into** a section rather than over it.
 *
 * @param content - Whole document or note body.
 * @returns Start lines, in document order.
 */
export const blockStartLines = (content: string): readonly number[] => {
  const map = readBlocks(content);
  const starts: number[] = [];
  let index = 0;

  while (index < map.lines.length) {
    starts.push(index);

    const delimited = map.delimited.get(index);
    if (delimited !== undefined) {
      index = delimited.to + 1;
      continue;
    }
    if (map.headings.has(index)) {
      // The section is a block, and the blocks inside it are blocks too.
      index += 1;
      continue;
    }
    const item = listItemOf(map.lines[index] as string);
    if (item !== null) {
      index = endOfItem(map.lines, index, indentWidth(map.lines[index] as string)) + 1;
      continue;
    }
    if (isPlain(map, index)) {
      let to = index;
      while (to + 1 < map.lines.length && isPlain(map, to + 1)) {
        to += 1;
      }
      index = to + 1;
      continue;
    }
    index += 1;
  }
  return starts;
};

/**
 * The gap a pointer names, whether or not dropping there would be a move.
 *
 * The slot is the whole answer for a **copy**: copied content "exists in both
 * locations" (R71), so dropping a copy into one of the gaps the original already
 * touches is exactly how a paragraph is duplicated. For a move those two gaps
 * mean "never mind" instead, which is the one thing {@link dropIndex} adds.
 *
 * @param anchor - The block under the pointer.
 * @param half - Which half of the anchor the pointer is in.
 * @returns The line index to insert before.
 */
export const dropSlot = (anchor: LineRange, half: 'top' | 'bottom'): number =>
  half === 'top' ? anchor.from : anchor.to + 1;

/**
 * Where a dragged block would land, given the block the pointer is over.
 *
 * The pointer is in one half of the anchor block or the other, and the slot it
 * names is the gap above or below that block. Dropping a block back into one of
 * the two gaps it already touches is **not** a move: asking for it is how a hand
 * says "never mind", and a document that changes when nothing moved is a
 * document that has to be undone.
 *
 * @param dragged - The block being dragged.
 * @param anchor - The block under the pointer.
 * @param half - Which half of the anchor the pointer is in.
 * @returns The line index to insert before, or `null` when that is no move.
 */
export const dropIndex = (
  dragged: LineRange,
  anchor: LineRange,
  half: 'top' | 'bottom',
): number | null => {
  const index = dropSlot(anchor, half);
  if (index >= dragged.from && index <= dragged.to + 1) {
    return null;
  }
  return index;
};
