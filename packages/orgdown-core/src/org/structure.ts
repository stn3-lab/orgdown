import { findDrawers } from './drawers.ts';
import { tableCells, tableRule, type ColumnAlignment } from './tables.ts';

/**
 * The document as a reader sees it, rather than as lines (`ADR-0046`).
 *
 * Everything below is a *grouping* of lines that already have rules elsewhere
 * in this package: a table is lines {@link tableCells} accepts, a block is
 * `#+BEGIN_…`/`#+END_…`, a drawer is what {@link findDrawers} found. Nothing
 * here decides how anything looks — a host does that, and two hosts that group
 * differently would be two answers to "what is a table".
 *
 * Line numbers are kept on every block because callers act on lines: a checkbox
 * is toggled by line index, and a link lands on one.
 */

/** A run of lines a reader sees as one thing. */
export type DocumentBlock =
  /** A blank line, kept because a blank line is a paragraph break. */
  | { readonly kind: 'blank'; readonly start: number; readonly end: number }
  /** Prose: possibly several lines, possibly list items. */
  | { readonly kind: 'paragraph'; readonly start: number; readonly end: number }
  /** Rows of pipes, with the alignments Org wrote in the rule when it did. */
  | {
      readonly kind: 'table';
      readonly start: number;
      readonly end: number;
      readonly alignments: readonly ColumnAlignment[] | null;
    }
  /**
   * A greater or lesser block: `#+BEGIN_QUOTE`, `#+BEGIN_SRC`, `#+BEGIN_EXAMPLE`
   * and their siblings.
   */
  | {
      readonly kind: 'block';
      readonly start: number;
      readonly end: number;
      /** The name as written, upper-cased: `QUOTE`, `SRC`, `EXAMPLE`. */
      readonly name: string;
      /** What follows `BEGIN_SRC`, e.g. `python`. */
      readonly argument: string;
      /** Whether an `#+END_` line closed it. */
      readonly closed: boolean;
    }
  /** A drawer, including its markers, which are lines of the document too. */
  | {
      readonly kind: 'drawer';
      readonly start: number;
      readonly end: number;
      readonly name: string;
      /** Whether an `:END:` line closed it. */
      readonly closed: boolean;
    };

/** `#+BEGIN_NAME argument`, indented or not. */
const BLOCK_BEGIN = /^\s*#\+BEGIN_([A-Za-z0-9_-]+)\b(.*)$/iu;

/** What a delimited block is drawn as, or `null` when it has no panel of its own. */
export type BlockPanel = 'quote' | 'code';

/**
 * Blocks whose contents are **copied**, not read (`ADR-0207`).
 *
 * Org's own exporter asks, for every line that looks like a keyword, whether
 * the element at that point *is* one — and inside a source block, an example, an
 * export block or a verse it is not, because those contents are text nobody
 * parses. That is why a `#+INCLUDE:` written inside a source block stays code in
 * Emacs, while the same line inside a `#+BEGIN_QUOTE` is a request and is
 * expanded (both measured on Emacs 31.1).
 *
 * The four names are a list rather than a rule because that is what they are:
 * the block names whose bodies this application also refuses to read as Org —
 * the editor does not fold or link inside them, and the exporters escape them.
 */
const VERBATIM_BLOCKS: ReadonlySet<string> = new Set(['SRC', 'EXAMPLE', 'EXPORT', 'VERSE']);

/**
 * Whether a block's contents are text to copy rather than Org to read.
 *
 * @param name - The block name as written, any case.
 * @returns True for the four kinds that are copied.
 */
export const isVerbatimBlock = (name: string): boolean => VERBATIM_BLOCKS.has(name.toUpperCase());

/**
 * The panel a `#+BEGIN_…` block gets when it is read, written or folded.
 *
 * One rule, asked by both surfaces: the reading surface draws a code block as a
 * mono panel and a quotation as a bar, and the editor draws the same two things
 * behind its fold label. Which names are code was written out in three places
 * before this function existed — a reader that answered `SRC` is code and an
 * editor that answered `EXAMPLE` is prose would have been a difference nobody
 * could see coming.
 *
 * `null` is not "a third kind": it means this block has no panel, which is what
 * the reading surface does with a block it does not know.
 *
 * @param name - The block's name. Org reads `#+begin_src` and `#+BEGIN_SRC` as
 *   the same block, so the comparison is case-insensitive here too, even though
 *   `documentBlocks` reports the upper-cased spelling.
 * @returns `'quote'`, `'code'`, or `null`.
 */
export const blockPanelOf = (name: string): BlockPanel | null => {
  const upper = name.toUpperCase();
  if (upper === 'QUOTE' || upper === 'VERSE') {
    return 'quote';
  }
  if (upper === 'SRC' || upper === 'EXAMPLE' || upper === 'EXPORT') {
    return 'code';
  }
  return null;
};

/** A table, read as rows. */
export interface TableContent {
  /** The rows, without the rule, each split into cells. */
  readonly rows: readonly (readonly string[])[];
  /**
   * How many leading rows are the header.
   *
   * Org's convention: the rows above the rule label the columns beneath them,
   * so the rule is where the header ends.
   */
  readonly headCount: number;
  /** The alignments the rule declared, when it declared any. */
  readonly alignments: readonly ColumnAlignment[] | null;
}

/**
 * Reads the rows of a table that is already known to be one.
 *
 * One reader for the two places that draw a table — the reading surface and the
 * editor's live preview — because "where does the header end" and "which line is
 * the rule" are the same questions in both, and an answer that differed between
 * them would be a table that changes shape when you click it.
 *
 * @param lines - The document's lines.
 * @param start - First line of the table.
 * @param end - Last line of the table.
 * @returns The rows, the header count and the alignments.
 */
export const tableContent = (
  lines: readonly string[],
  start: number,
  end: number,
): TableContent => {
  const rows: string[][] = [];
  let headCount = 0;
  let alignments: readonly ColumnAlignment[] | null = null;

  for (let index = start; index <= end; index += 1) {
    const text = lines[index] ?? '';
    const rule = tableRule(text);
    if (rule !== null) {
      // The first rule is where the header ends; a second one is a separator
      // inside the body, which Org does not define and neither do we.
      headCount = rows.length;
      alignments ??= rule;
      continue;
    }
    const cells = tableCells(text);
    if (cells !== null) {
      rows.push([...cells]);
    }
  }

  return { rows, headCount, alignments };
};

/** `#+END_NAME`, indented or not. */
const BLOCK_END = /^\s*#\+END_([A-Za-z0-9_-]+)\s*$/iu;

/**
 * Groups a document into the runs a reader sees.
 *
 * A paragraph is everything that is not one of the shapes above, which includes
 * the lines of a list: an item is a line-level fact ({@link listItemOf}) and a
 * run of items is still prose until a host draws it.
 *
 * @param content - Whole document or note body.
 * @returns The blocks, in document order, covering every line exactly once.
 */
export const documentBlocks = (content: string): readonly DocumentBlock[] => {
  const lines = content.split('\n');
  const blocks: DocumentBlock[] = [];

  /*
   * Drawers are read once for the whole document, by the same function the
   * exporter and the editor ask: a drawer's end is a question about state, and
   * three readers answering it three ways is how a logbook gets mistaken for
   * metadata.
   */
  const drawers = new Map(findDrawers(content).map((drawer) => [drawer.startLine, drawer]));

  let index = 0;
  while (index < lines.length) {
    const line = lines[index] as string;

    const drawer = drawers.get(index);
    if (drawer !== undefined) {
      const end = drawer.endLine ?? lines.length - 1;
      blocks.push({
        kind: 'drawer',
        start: index,
        end,
        name: drawer.name,
        closed: drawer.endLine !== null,
      });
      index = end + 1;
      continue;
    }

    if (line.trim() === '') {
      blocks.push({ kind: 'blank', start: index, end: index });
      index += 1;
      continue;
    }

    const begin = BLOCK_BEGIN.exec(line);
    if (begin !== null) {
      const name = (begin[1] as string).toUpperCase();
      /*
       * The matching end is the first `#+END_` of the same kind: Org reads it
       * that way, and a block that is never closed runs to the end of the file
       * rather than swallowing the rest of the document silently.
       */
      let end = lines.length - 1;
      let closed = false;
      for (let scan = index + 1; scan < lines.length; scan += 1) {
        const closing = BLOCK_END.exec(lines[scan] as string);
        if (closing !== null && (closing[1] as string).toUpperCase() === name) {
          end = scan;
          closed = true;
          break;
        }
      }
      blocks.push({
        kind: 'block',
        start: index,
        end,
        name,
        argument: (begin[2] as string).trim(),
        closed,
      });
      index = end + 1;
      continue;
    }

    if (tableCells(line) !== null) {
      let end = index;
      let alignments: readonly ColumnAlignment[] | null = null;
      while (end < lines.length && tableCells(lines[end] as string) !== null) {
        const rule = tableRule(lines[end] as string);
        if (rule !== null && alignments === null) {
          alignments = rule;
        }
        end += 1;
      }
      blocks.push({ kind: 'table', start: index, end: end - 1, alignments });
      index = end;
      continue;
    }

    /*
     * Prose runs until something that is not prose: a blank line, a block
     * marker, a drawer, or a row of pipes. A list item does not end it — the
     * items of one list belong together, and which line is an item is a
     * question for the host that draws them.
     */
    let end = index;
    while (end + 1 < lines.length) {
      const next = lines[end + 1] as string;
      if (
        next.trim() === '' ||
        drawers.has(end + 1) ||
        BLOCK_BEGIN.test(next) ||
        tableCells(next) !== null
      ) {
        break;
      }
      end += 1;
    }
    blocks.push({ kind: 'paragraph', start: index, end });
    index = end + 1;
  }

  return blocks;
};
