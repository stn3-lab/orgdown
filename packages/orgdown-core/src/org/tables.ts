/**
 * Org tables, as far as anything but an editor needs to know them.
 *
 * A table is lines that begin and end with a pipe, separated by a rule made of
 * dashes where Org uses `+` between columns instead of `|`. That one detail is
 * why this lives in one place: an exporter that splits a rule on `|` sees a
 * single cell, and a Markdown exporter that copies the rule verbatim produces
 * something GitHub will not render as a table at all.
 */

/** Where a column's content sits. */
export type ColumnAlignment = 'left' | 'center' | 'right' | 'default';

/**
 * Splits a table row into its cells.
 *
 * @param line - Line to read.
 * @returns The cells, trimmed, or `null` when the line is not a table row.
 */
export const tableCells = (line: string): readonly string[] | null => {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) {
    return null;
  }

  // Org tolerates a row whose last pipe was left off.
  const body = trimmed.endsWith('|') ? trimmed.slice(1, -1) : trimmed.slice(1);
  return body.split('|').map((cell) => cell.trim());
};

/** One cell of a table's rule. */
const RULE_CELL = /^[-:]+$/;

/**
 * Reads the rule under a table's first row.
 *
 * @param line - Line to read.
 * @returns One alignment per column, or `null` when the line is not a rule.
 */
export const tableRule = (line: string): readonly ColumnAlignment[] | null => {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) {
    return null;
  }

  const parts = trimmed
    .slice(1, -1)
    .split(/[|+]/)
    .map((part) => part.trim());
  if (parts.length === 0 || !parts.every((part) => RULE_CELL.test(part))) {
    return null;
  }

  return parts.map((part) => {
    const left = part.startsWith(':');
    const right = part.endsWith(':');
    if (left && right) {
      return 'center';
    }
    return left ? 'left' : right ? 'right' : 'default';
  });
};

/**
 * Reports whether a line is a table rule.
 * @param line - Line to read.
 * @returns `true` for `|---+---|` and `|:--|--:|`.
 */
export const isTableRule = (line: string): boolean => tableRule(line) !== null;

/**
 * Writes a rule the way Markdown wants it.
 *
 * Org and Markdown disagree about the separator character *and* about how many
 * dashes are enough, so the rule is rebuilt from the alignment rather than
 * translated.
 *
 * @param alignments - One alignment per column.
 * @returns A Markdown table rule, or `null` when there are no columns.
 */
export const markdownTableRule = (
  alignments: readonly ColumnAlignment[],
): string | null => {
  if (alignments.length === 0) {
    return null;
  }

  const cells = alignments.map((alignment) => {
    switch (alignment) {
      case 'left':
        return ':---';
      case 'center':
        return ':---:';
      case 'right':
        return '---:';
      default:
        return '---';
    }
  });

  return `| ${cells.join(' | ')} |`;
};

/**
 * Writes a table row the way Markdown wants it.
 * @param cells - Cell contents.
 * @returns A Markdown row, or `null` when there are no cells.
 */
export const markdownTableRow = (cells: readonly string[]): string | null =>
  cells.length === 0 ? null : `| ${cells.join(' | ')} |`;

/**
 * How wide a cell is on screen.
 *
 * A table is read, not compiled: aligning by JavaScript string length would
 * leave every column of Chinese text visibly crooked, because those glyphs take
 * two cells in a monospaced font. The ranges below are the ones that matter in
 * practice — CJK, kana, Hangul and full-width punctuation.
 *
 * @param text - Cell contents.
 * @returns Width in character cells.
 */
export const displayWidth = (text: string): number => {
  let width = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    const wide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6);
    width += wide ? 2 : 1;
  }
  return width;
};

/** Pads a cell to a width, counting display width rather than characters. */
const padTo = (text: string, width: number): string =>
  `${text}${' '.repeat(Math.max(0, width - displayWidth(text)))}`;

/** One line of a table, as read back. */
interface TableLine {
  readonly kind: 'row' | 'rule';
  readonly cells: readonly string[];
  /** Alignment per column, for a rule. */
  readonly alignments: readonly ColumnAlignment[];
}

/**
 * Reads a table's lines.
 * @param lines - Candidate lines, in order.
 * @returns Their contents, or `null` when no line is a table.
 */
const readTable = (lines: readonly string[]): readonly TableLine[] | null => {
  if (lines.length === 0) {
    return null;
  }

  const read: TableLine[] = [];
  for (const line of lines) {
    const rule = tableRule(line);
    if (rule !== null) {
      read.push({ kind: 'rule', cells: [], alignments: rule });
      continue;
    }
    const cells = tableCells(line);
    if (cells === null) {
      return null;
    }
    read.push({ kind: 'row', cells, alignments: [] });
  }
  return read;
};

/** How many columns the widest row has. */
const columnCount = (table: readonly TableLine[]): number =>
  table.reduce((widest, line) => Math.max(widest, line.cells.length), 0);

/** The width each column needs, in display cells. */
const columnWidths = (table: readonly TableLine[], columns: number): readonly number[] => {
  const widths = Array.from({ length: columns }, () => 1);
  for (const line of table) {
    line.cells.forEach((cell, index) => {
      widths[index] = Math.max(widths[index] ?? 1, displayWidth(cell));
    });
  }
  return widths;
};

/**
 * Renders a rule at the given widths, keeping the alignment it declared.
 * @param alignments - Per-column alignment; missing entries default.
 * @param widths - Display width per column.
 * @returns The rule line.
 */
const renderRule = (
  alignments: readonly ColumnAlignment[],
  widths: readonly number[],
): string => {
  const cells = widths.map((width, index) => {
    const dashes = '-'.repeat(Math.max(1, width));
    switch (alignments[index] ?? 'default') {
      case 'left':
        return `:${dashes}`;
      case 'right':
        return `${dashes}:`;
      case 'center':
        return `:${dashes}:`;
      default:
        return dashes;
    }
  });
  return `|${cells.join('+')}|`;
};

/**
 * Renders a data row at the given widths.
 * @param cells - Cell contents.
 * @param widths - Display width per column.
 * @returns The row line.
 */
const renderRow = (cells: readonly string[], widths: readonly number[]): string =>
  /*
   * Every cell is padded, including a trailing empty one: trimming the line
   * would make a row of blanks shorter than its neighbours and the table would
   * stop lining up exactly where a new row starts.
   */
  `| ${widths.map((width, index) => padTo(cells[index] ?? '', width)).join(' | ')} |`;

/** Where a caret is: which line, and which column within it. */
export interface TablePosition {
  readonly line: number;
  /** Zero-based character column. */
  readonly column: number;
}

/** What aligning did, and where the caret ended up. */
export interface AlignedTable {
  /** The whole document, with the table aligned. */
  readonly text: string;
  /** Caret position after the move. */
  readonly caret: TablePosition;
}

/** Index of the cell a column falls in, or the last one. */
const cellAt = (line: string, column: number): number => {
  const before = line.slice(0, column);
  // Pipes at the start and end delimit rather than separate, so only the inner
  // ones count as boundaries.
  return Math.max(0, before.split('|').length - 2);
};

/**
 * Aligns the table a line belongs to, and moves to the next cell.
 *
 * This is Org's Tab: inside a table the key tidies the columns and walks to the
 * next cell rather than indenting a line, and pressing it in the last cell of
 * the last row adds a row, which is how a table grows without reaching for the
 * mouse. Columns are aligned by display width, so a table of Chinese aligns as
 * well as a table of English.
 *
 * @param content - Whole document.
 * @param position - Where the caret is.
 * @param direction - `1` for the next cell, `-1` for the previous one.
 * @returns The aligned document and the new caret, or `null` when the caret is
 *   not in a table.
 */
export const alignTable = (
  content: string,
  position: TablePosition,
  direction: 1 | -1 = 1,
): AlignedTable | null => {
  const lines = content.split('\n');
  const anchor = lines[position.line];
  if (anchor === undefined || tableCells(anchor) === null) {
    return null;
  }

  // The block is the run of table lines around the caret.
  let start = position.line;
  while (start > 0 && tableCells(lines[start - 1] as string) !== null) {
    start -= 1;
  }
  let end = position.line;
  while (end + 1 < lines.length && tableCells(lines[end + 1] as string) !== null) {
    end += 1;
  }

  const block = lines.slice(start, end + 1);
  const table = readTable(block);
  if (table === null) {
    return null;
  }

  const columns = columnCount(table);
  const widths = columnWidths(table, columns);
  const rows = table.filter((line) => line.kind === 'row');

  const rowIndexInBlock = position.line - start;
  const anchorIsRule = table[rowIndexInBlock]?.kind === 'rule';
  // The caret's row is the first row at or after the line it is on, so pressing
  // Tab on a rule behaves like pressing it on the row beneath.
  const rowIndex = anchorIsRule
    ? rows.findIndex((row) => table.indexOf(row) > rowIndexInBlock)
    : rows.findIndex((row) => table.indexOf(row) === rowIndexInBlock);
  const from = rowIndex < 0 ? Math.max(0, rows.length - 1) : rowIndex;
  const isLastRow = from === rows.length - 1;
  const anchorColumn = anchorIsRule ? 0 : cellAt(anchor, position.column);

  /*
   * Tab in the last cell of the last row adds a row; Shift-Tab in the first
   * cell of the first row stays put. Either way the caret ends inside a cell
   * rather than beside a pipe.
   */
  const addRow = direction === 1 && isLastRow && anchorColumn >= columns - 1;
  const targetRow = addRow ? rows.length : from;
  const targetColumn = addRow ? 0 : Math.min(Math.max(anchorColumn + direction, 0), Math.max(0, columns - 1));

  const rendered: string[] = [];
  let caret: TablePosition = { line: start, column: 2 };
  let dataRow = 0;
  for (const line of table) {
    if (line.kind === 'rule') {
      rendered.push(renderRule(line.alignments, widths));
      continue;
    }
    const text = renderRow(line.cells, widths);
    rendered.push(text);
    if (dataRow === targetRow) {
      caret = { line: start + rendered.length - 1, column: cellStartColumn(text, targetColumn) };
    }
    dataRow += 1;
  }
  if (addRow) {
    const text = renderRow([], widths);
    rendered.push(text);
    caret = { line: start + rendered.length - 1, column: cellStartColumn(text, 0) };
  }

  const aligned = [...lines.slice(0, start), ...rendered, ...lines.slice(end + 1)];
  return { text: aligned.join('\n'), caret };
};

/**
 * Finds where a cell's content begins on a rendered row.
 * @param line - Rendered row.
 * @param cell - Zero-based cell index.
 * @returns Character column of the cell's first character.
 */
const cellStartColumn = (line: string, cell: number): number => {
  let seen = 0;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] !== '|') {
      continue;
    }
    if (seen === cell) {
      return index + 2;
    }
    seen += 1;
  }
  return line.length;
};
