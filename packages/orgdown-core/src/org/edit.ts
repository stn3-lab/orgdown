/**
 * Line-scoped structural edits.
 *
 * Each function takes the full text and returns new text, so a caller can apply
 * an edit without holding a mutable model. Ranges that are not targeted are
 * copied verbatim, which is the same discipline as the journal writer: an edit
 * must never reformat text the user wrote.
 */

import type { OrgCheckbox } from './inline.ts';

/**
 * Matches a list item that carries a checkbox.
 *
 * `-`, `+` and ordered markers only: `*` is a headline, and Org allows it as a
 * bullet so rarely that treating it as one turns `* [ ] a heading` into a task
 * (ADR-0010).
 */
export const CHECKBOX_LINE_PATTERN = /^(\s*(?:[-+]|\d+[.)])\s+\[)([ xX-])(\])/;

/** One level of outliner indentation. Matches what an editor inserts for Tab. */
export const INDENT_UNIT = '  ';

/** A run of lines, inclusive at both ends, zero-based. */
export interface LineRange {
  /** First line of the range. */
  readonly from: number;
  /** Last line of the range. */
  readonly to: number;
}

/** The marker and optional checkbox a list item starts with. */
const LIST_ITEM_PREFIX = /^(\s*)([-+]|\d+[.)])([ \t]+)(\[[ xX-]\][ \t]+)?/;

/** A headline, which is not a list item however much `*` looks like a bullet. */
const HEADLINE_LINE = /^\*+\s/;

/** A list item, as it is written. */
export interface OrgListItem {
  /** Whitespace before the marker, which is the item's depth. */
  readonly indent: string;
  /** The marker as written: `-`, `+`, `3.` or `1)`. */
  readonly marker: string;
  /** Whether the marker is a number. */
  readonly ordered: boolean;
  /** The checkbox this item carries, or `null` when it is only a list item. */
  readonly checkbox: OrgCheckbox | null;
  /** Offset where the item's own text begins. */
  readonly textStart: number;
}

/**
 * Reads the list item a line starts with.
 *
 * The same prefix the editor continues on Enter and the tokenizer reads a
 * checkbox from, exposed so a reader can draw a bullet instead of three
 * characters. `*` is deliberately not a bullet: it is a headline, and Org's own
 * tolerance for it as one would turn `* [ ] a heading` into a task
 * (`ADR-0010`).
 *
 * @param line - A single line of Org text.
 * @returns The item's shape, or `null` when the line is not a list item.
 */
export const listItemOf = (line: string): OrgListItem | null => {
  if (HEADLINE_LINE.test(line)) {
    return null;
  }

  const match = LIST_ITEM_PREFIX.exec(line);
  if (match === null) {
    return null;
  }

  const [, indent, marker = '', , checkboxText] = match;
  const state = checkboxText?.trim().slice(1, -1);
  const checkbox: OrgCheckbox | null =
    state === undefined || state === ''
      ? null
      : state === ' '
        ? 'empty'
        : state.toLowerCase() === 'x'
          ? 'done'
          : 'partial';

  return {
    indent,
    marker,
    ordered: /\d/u.test(marker),
    checkbox,
    textStart: match[0].length,
  };
};

/** The text and caret a continuation asks for. */
export interface ContinuedLine {
  /** The whole text after the edit. */
  readonly text: string;
  /** Caret offset within {@link ContinuedLine.text}. */
  readonly caret: number;
}

/**
 * Numbers the next ordered item, and repeats any other marker.
 * @param marker - Marker from the current line, e.g. `3.`.
 * @returns The marker the new line should carry.
 */
const nextMarker = (marker: string): string => {
  const ordered = /^(\d+)([.)])$/.exec(marker);
  return ordered === null ? marker : `${Number(ordered[1]) + 1}${ordered[2]}`;
};

/**
 * Continues a list item, the way pressing Enter inside one should (`F-OE-003`
 * AC5).
 *
 * Org continues what it recognises: a new item at the same depth, a checkbox
 * when the item was a task, the next number in an ordered list. Pressing Enter
 * on an *empty* item is how a list ends, so the marker is removed instead of
 * being repeated — which is also the only way to stop the continuation without
 * reaching for the mouse.
 *
 * Text after the caret moves to the new item, so Enter splits an item rather
 * than discarding the tail.
 *
 * @param content - Full text.
 * @param caret - Caret offset within it.
 * @returns The text and caret to adopt, or `null` when the line is not a list
 *   item and Enter should do whatever it normally does.
 */
export const continueList = (content: string, caret: number): ContinuedLine | null => {
  if (caret < 0 || caret > content.length) {
    return null;
  }

  const lineStart = content.lastIndexOf('\n', caret - 1) + 1;
  const newlineAt = content.indexOf('\n', caret);
  const lineEnd = newlineAt === -1 ? content.length : newlineAt;
  const line = content.slice(lineStart, lineEnd);

  if (HEADLINE_LINE.test(line)) {
    return null;
  }

  const match = LIST_ITEM_PREFIX.exec(line);
  if (match === null) {
    return null;
  }

  const [prefix, indent, marker, gap, checkbox] = match;
  // A caret inside the marker is not a request to continue anything.
  if (caret - lineStart < prefix.length) {
    return null;
  }

  if (line.slice(prefix.length).trim() === '') {
    /*
     * An empty item ends the list. The line keeps nothing but its content —
     * not even the indentation, which would be an invisible space-only line.
     */
    return {
      text: content.slice(0, lineStart) + content.slice(lineEnd),
      caret: lineStart,
    };
  }

  const next = `\n${indent}${nextMarker(marker)}${gap}${checkbox === undefined ? '' : '[ ] '}`;
  return {
    text: content.slice(0, caret) + next + content.slice(caret),
    caret: caret + next.length,
  };
};

/**
 * Reports whether a line is a checkbox list item.
 * @param line - Line to inspect.
 * @returns `true` when the line starts with a list bullet and a checkbox.
 */
export const isCheckboxLine = (line: string): boolean => CHECKBOX_LINE_PATTERN.test(line);

/**
 * Whether a line is prose: the one kind of line that swallows its neighbour.
 *
 * A line of prose runs into the prose above or below it — that is what a
 * paragraph *is* — while a list item, a headline, a keyword and a table row all
 * begin with something that keeps them apart. So this is the question a moved
 * block asks about the lines it lands between: only prose needs the blank line
 * that stops it being read as part of the paragraph next to it.
 *
 * @param line - The line to look at, or `undefined` past either end.
 * @returns `true` when the line is prose.
 */
const isProse = (line: string | undefined): boolean =>
  line !== undefined &&
  line.trim() !== '' &&
  !/^\*+\s/u.test(line) &&
  !line.startsWith('#+') &&
  !/^\s*\|/u.test(line) &&
  listItemOf(line) === null;

/**
 * Toggles the checkbox on one line.
 *
 * Only the single state character changes, so surrounding indentation, bullet
 * style and trailing text are preserved exactly. A checked box becomes empty,
 * and any other state (including the partial `[-]`) becomes checked.
 *
 * @param content - Full block content.
 * @param lineIndex - Zero-based line index within the content.
 * @returns New content, unchanged when the line carries no checkbox.
 */
export const toggleCheckboxOnLine = (content: string, lineIndex: number): string => {
  const lines = content.split('\n');
  const line = lines[lineIndex];
  if (line === undefined) {
    return content;
  }

  const match = CHECKBOX_LINE_PATTERN.exec(line);
  if (match === null) {
    return content;
  }

  const nextState = match[2].toLowerCase() === 'x' ? ' ' : 'X';
  const [, bullet, , closingBracket] = match;
  lines[lineIndex] = `${bullet}${nextState}${closingBracket}${line.slice(match[0].length)}`;
  return lines.join('\n');
};

/** The character Org writes inside the brackets for each state. */
const CHECKBOX_STATE_MARK: Readonly<Record<OrgCheckbox, string>> = {
  empty: ' ',
  partial: '-',
  done: 'X',
};

/**
 * Sets the checkbox on one line to a named state.
 *
 * The sibling of {@link toggleCheckboxOnLine}, for the callers that know where
 * a task is going rather than that it is going somewhere else: a board column
 * says "in progress", not "next". One character changes and everything else on
 * the line is preserved byte for byte, so a card dragged between columns is a
 * one-character edit in the file.
 *
 * @param content - Full block content.
 * @param lineIndex - Zero-based line index within the content.
 * @param state - State to write.
 * @returns New content, unchanged when the line carries no checkbox.
 */
export const setCheckboxStateOnLine = (
  content: string,
  lineIndex: number,
  state: OrgCheckbox,
): string => {
  const lines = content.split('\n');
  const line = lines[lineIndex];
  if (line === undefined) {
    return content;
  }

  const match = CHECKBOX_LINE_PATTERN.exec(line);
  if (match === null) {
    return content;
  }

  const [, bullet, current, closingBracket] = match;
  const mark = CHECKBOX_STATE_MARK[state];
  if (current === mark) {
    return content;
  }

  lines[lineIndex] = `${bullet}${mark}${closingBracket}${line.slice(match[0].length)}`;
  return lines.join('\n');
};

/**
 * Indents a range of lines by one level.
 *
 * Blank lines are left alone: indenting them would produce whitespace-only
 * lines that are invisible in an editor but noisy in every diff.
 *
 * @param content - Full block content.
 * @param fromLine - First line of the range, zero-based.
 * @param toLine - Last line of the range, zero-based and inclusive.
 * @returns New content.
 */
export const indentLines = (content: string, fromLine: number, toLine: number): string => {
  const lines = content.split('\n');
  return lines
    .map((line, index) =>
      index >= fromLine && index <= toLine && line !== '' ? `${INDENT_UNIT}${line}` : line,
    )
    .join('\n');
};

/**
 * Removes one level of indentation from a range of lines.
 *
 * A tab counts as one level, and a line indented by less than a full unit loses
 * whatever it has, so repeated outdenting always reaches column zero.
 *
 * @param content - Full block content.
 * @param fromLine - First line of the range, zero-based.
 * @param toLine - Last line of the range, zero-based and inclusive.
 * @returns New content.
 */
export const outdentLines = (content: string, fromLine: number, toLine: number): string => {
  const lines = content.split('\n');
  return lines
    .map((line, index) => {
      if (index < fromLine || index > toLine || line === '') {
        return line;
      }
      if (line.startsWith('\t')) {
        return line.slice(1);
      }
      if (line.startsWith(INDENT_UNIT)) {
        return line.slice(INDENT_UNIT.length);
      }
      const leading = /^[ \t]+/.exec(line)?.[0] ?? '';
      return line.slice(leading.length);
    })
    .join('\n');
};

/**
 * Moves a range of lines one position up or down.
 *
 * The whole range travels together, so callers can move a single line or a
 * selected block without special-casing either.
 *
 * @param content - Full block content.
 * @param fromLine - First line of the range, zero-based.
 * @param toLine - Last line of the range, zero-based and inclusive.
 * @param direction - Direction to move.
 * @returns New content, unchanged at the boundary or for an invalid range.
 */
export const moveLines = (
  content: string,
  fromLine: number,
  toLine: number,
  direction: 'up' | 'down',
): string => {
  const lines = content.split('\n');
  if (fromLine < 0 || toLine >= lines.length || fromLine > toLine) {
    return content;
  }
  if (direction === 'up' && fromLine === 0) {
    return content;
  }
  if (direction === 'down' && toLine === lines.length - 1) {
    return content;
  }

  const block = lines.splice(fromLine, toLine - fromLine + 1);
  lines.splice(direction === 'up' ? fromLine - 1 : fromLine + 1, 0, ...block);
  return lines.join('\n');
};

/** Where a moved range ended up. */
export interface MovedRange {
  /** The whole text after the move. */
  readonly text: string;
  /** First line of the range in its new place. */
  readonly from: number;
  /** Last line of the range in its new place. */
  readonly to: number;
}

/**
 * Moves a range of lines to another place in the document.
 *
 * {@link moveLines} is the same move one position at a time, which is what a
 * key does; this is what a **hand** does — the range is lifted out and put down
 * wherever it was dropped, in one edit, so the whole drag is one undo step
 * (`F-CI-003` US3 AC5, `ADR-0054`'s rule that an edit is one step whatever it
 * touched).
 *
 * `target` is a line index in the **original** document, meaning "before this
 * line". The two gaps the range already touches — and any index inside it — are
 * not moves: a drop that lands back where it started returns the text unchanged,
 * and the caller can tell from the returned range that nothing happened.
 *
 * @param content - Full document text.
 * @param range - Lines to move, inclusive.
 * @param target - Line to insert before, in the original numbering.
 * @returns The new text, and where the range now starts and ends.
 */
export const moveRange = (content: string, range: LineRange, target: number): MovedRange => {
  const lines = content.split('\n');
  const { from, to } = range;
  /*
   * A file that ends with a newline ends with an empty last line, and that line
   * is not a place: dropping "at the very end" means after the last line that
   * has something on it, not after the shadow the final newline casts.
   */
  const end = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
  const wanted = target >= 0 && target <= lines.length ? Math.min(target, end) : -1;
  const isNoMove =
    from < 0 ||
    to >= lines.length ||
    from > to ||
    wanted < 0 ||
    (wanted >= from && wanted <= to + 1);

  if (isNoMove) {
    return { text: content, from, to };
  }

  const block = lines.slice(from, to + 1);
  /*
   * The seam. A run of lines is taken out of a document that has blank lines
   * around it, and putting the two sides back together naively leaves a gap
   * nobody asked for — the same problem {@link cutRange} solves one line at a
   * time, here for the *place the run left*:
   *
   * * two blank neighbours collapse to one;
   * * a run taken from the **top** of the document leaves no leading blank line,
   *   and one taken from the **foot** leaves no trailing one — a note that starts
   *   with an empty line is a note somebody has to tidy. (Carrying several blocks
   *   at once, `ADR-0114`, is what made this visible: moving the first paragraph
   *   to the end used to leave the file starting with a blank.)
   *
   * The line a final newline casts is not a blank line here: it is the file's own
   * ending, and removing it would rewrite the document's shape.
   */
  const lastMeaningful = lines[lines.length - 1] === '' ? lines.length - 2 : lines.length - 1;
  const blank = (line: string | undefined): boolean =>
    line !== undefined && line.trim() === '';
  const before = lines[from - 1];
  const after = to + 1 <= lastMeaningful ? lines[to + 1] : undefined;
  const removed = new Set<number>();
  for (let index = from; index <= to; index += 1) {
    removed.add(index);
  }
  if (blank(before) && blank(after)) {
    removed.add(to + 1);
  } else if (from === 0 && blank(after)) {
    removed.add(to + 1);
  } else if (to === lastMeaningful && blank(before)) {
    removed.add(from - 1);
  }

  const rest = lines.filter((_, index) => !removed.has(index));
  /*
   * The index has to be read in the document that no longer holds the range:
   * everything after it has moved up by the block's own length — and by the line
   * the seam gave back, if that line was above the target.
   */
  const at = lines.slice(0, wanted).filter((_, index) => !removed.has(index)).length;
  /*
   * The landing side of the same problem, and the reason `appendBlock` exists for
   * the cross-note case: a paragraph written straight under another one *is* that
   * paragraph's next line. One blank line, and only where prose meets prose
   * (`ADR-0114`) — a list item landed under another list item stays in the list,
   * and a headline needs no blank before its first paragraph.
   */
  const gapAbove = at > 0 && isProse(rest[at - 1]) && isProse(block[0]);
  const gapBelow = at < rest.length && isProse(block[block.length - 1]) && isProse(rest[at]);
  const landed = at + (gapAbove ? 1 : 0);
  const next = [
    ...rest.slice(0, at),
    ...(gapAbove ? [''] : []),
    ...block,
    ...(gapBelow ? [''] : []),
    ...rest.slice(at),
  ];
  return { text: next.join('\n'), from: landed, to: landed + block.length - 1 };
};

/**
 * Copies a range of lines to another place in the same document.
 *
 * The drag with Option held (`F-CI-003` US3, `ADR-0112`): Apple's rule is that a
 * drop within one container moves and that a held Option forces it to copy,
 * because "copied content exists in both locations" (R71). So this is
 * {@link moveRange} without the cut — the same block, in the same order, written
 * in the gap the pointer named.
 *
 * The gap the range already occupies **is** a place here, unlike a move: dropping
 * a copy immediately beside the original is how a paragraph is duplicated, and
 * the returned range names the copy so the caret can follow it while the original
 * stays where it was.
 *
 * @param content - Full document text.
 * @param range - Lines to copy, inclusive.
 * @param target - Line to insert before, in the original numbering.
 * @returns The new text, and where the copy now starts and ends.
 */
export const copyRange = (content: string, range: LineRange, target: number): MovedRange => {
  const lines = content.split('\n');
  const { from, to } = range;
  const end = lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
  const wanted = target >= 0 && target <= lines.length ? Math.min(target, end) : -1;
  if (from < 0 || to >= lines.length || from > to || wanted < 0) {
    return { text: content, from, to };
  }

  const block = lines.slice(from, to + 1);
  const next = [...lines.slice(0, wanted), ...block, ...lines.slice(wanted)];
  return { text: next.join('\n'), from: wanted, to: wanted + block.length - 1 };
};

/** What cutting a range out of a document leaves behind. */
export interface CutRange {
  /** The document without the range. */
  readonly text: string;
  /** The range's own lines, joined, without a trailing newline. */
  readonly block: string;
}

/**
 * Cuts a range of lines out of a document.
 *
 * The other half of {@link moveRange}, for the case where the block is going to
 * a **different document** (`F-CI-003` US3.4) — the two files are two writes,
 * and this is the one that takes the text out of the first.
 *
 * One tidying rule, because a removal always creates the same problem: when the
 * lines above and below the cut are both blank, one of them goes. Removing a
 * paragraph from between two others otherwise leaves the double blank line that
 * a person tidies by hand, and a file this application wrote should not need
 * tidying. Only **one** blank line is dropped, and only when both sides are
 * blank, so a deliberate run of blank lines elsewhere is left alone.
 *
 * @param content - Full document text.
 * @param range - Lines to cut, inclusive.
 * @returns The document without the range, and the range itself.
 */
export const cutRange = (content: string, range: LineRange): CutRange => {
  const lines = content.split('\n');
  const { from, to } = range;
  if (from < 0 || to >= lines.length || from > to) {
    return { text: content, block: '' };
  }

  const block = lines.slice(from, to + 1).join('\n');
  const kept = [...lines.slice(0, from), ...lines.slice(to + 1)];
  const before = lines[from - 1];
  const after = lines[to + 1];
  if (before !== undefined && after !== undefined && before.trim() === '' && after.trim() === '') {
    kept.splice(from, 1);
  }

  return { text: kept.join('\n'), block };
};

/**
 * Appends a block to a document, in its own paragraph.
 *
 * The join is one blank line and no more: a block placed straight under the
 * last line of another document would become part of that paragraph, and two
 * blank lines would be a gap somebody has to clean up. A document that does not
 * end with a newline gets one, which is what every other writer in this
 * application does.
 *
 * @param content - Full document text.
 * @param block - The lines to append, as {@link cutRange} returned them.
 * @returns The new text.
 */
export const appendBlock = (content: string, block: string): string => {
  const trimmed = block.replace(/\s+$/u, '');
  if (trimmed === '') {
    return content;
  }
  const head = content.replace(/\s+$/u, '');
  return head === '' ? `${trimmed}\n` : `${head}\n\n${trimmed}\n`;
};

/**
 * Inserts a block of lines before one line, keeping one blank line of separation.
 *
 * The same rule as {@link appendBlock}, for a block that does not go at the end:
 * a block placed straight under the last line of a paragraph would become part
 * of that paragraph, and two blank lines would be a gap somebody has to clean
 * up. Blank lines above the insertion point are collapsed first, so writing
 * twice into the same place does not accumulate empty lines.
 *
 * This is the rule the journal writer has always used for a new entry; it lives
 * here because it is not a journal fact — anywhere a block is added between two
 * others, one blank line is what the result gets.
 *
 * @param lines - The document's lines, as they are.
 * @param at - Zero-based index to insert before; `lines.length` appends.
 * @param block - The lines to insert.
 * @returns A new line array; the input is not modified.
 */
export const insertBlockAt = (
  lines: readonly string[],
  at: number,
  block: readonly string[],
): readonly string[] => {
  const before = lines.slice(0, Math.max(0, at));
  const after = lines.slice(Math.max(0, at));

  while (before.length > 0 && before[before.length - 1].trim() === '') {
    before.pop();
  }

  const inserted = before.length > 0 ? [...before, '', ...block] : [...block];
  return after.length > 0 ? [...inserted, '', ...after] : inserted;
};
