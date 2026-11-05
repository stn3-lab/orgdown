/**
 * What a document looks like before it is read (`F-OE-005`, `ADR-0144`).
 *
 * Three surfaces show a document it did not write: a card in the notes feed, a
 * row in the notes list, and a material on a workbench canvas. They are the same
 * act — *let me recognise this without opening it* — so they are one rule, and
 * the rule is deliberately lossy: an excerpt is not the note. Markup is dropped
 * rather than escaped, because showing `*bold*` or `* 为什么有效` is showing the
 * file instead of the writing (`ADR-0131`'s standing complaint about the
 * workbench's first-line previews).
 *
 * Everything here is derived from the text on every read: a preview is a view,
 * so changing the document changes the preview, and there is nothing to keep in
 * step (`ADR-0002`).
 */

import { readStamps } from '@orgdown/orgdown-core';
import { spokenStamp } from '@/shared/lib/date/spoken-stamp';

/** How much of a document a preview shows; a preview is a label, not a document. */
export const PREVIEW_LIMIT = 140;

/**
 * Lines that say where a document is rather than what it says.
 *
 * Keywords (`#+TITLE:`), comments (`# export setup`), drawers (`:ID:`), and
 * the horizontal rules Org uses as section separators. They are structure: a
 * preview made of them would be a preview of the file.
 */
const SKIP_LINE = /^\s*(?:#\+|#(?:\s|$)|:[A-Za-z0-9_-]+:|-{5,}|={5,})/;

/**
 * A line that is nothing but an attachment link.
 *
 * Both spellings, because the application writes the labelled one when a file is
 * pasted or dropped, and `[[file:…]]` on a line of its own is a picture rather
 * than a sentence — it is the card's cover, not its excerpt.
 */
const ATTACHMENT_ONLY_LINE = /^\s*\[\[file:[^\]]+\](?:\[[^\]]*\])?\]\s*$/;

/**
 * A table's rule row: `|------+------|`.
 *
 * Punctuation only, so it says nothing a reader reads — while the cells on
 * either side of it do carry words, which is why only the rule goes.
 */
const TABLE_RULE_LINE = /^\s*\|?[-+|:\s]*-[-+|:\s]*\|?\s*$/;

/** A link, with its optional label: `[[target]]` or `[[target][words]]`. */
const LINK = /\[\[([^\]]+)\](?:\[([^\]]*)\])?\]/g;

/**
 * Emphasis markers, which Org reads as markup and a preview should not show.
 *
 * Applied to prose only: see {@link plainLine} for why the words a link shows
 * are not handed to it.
 */
const stripEmphasis = (text: string): string => text.replace(/[*/_=~+]/g, '');

/**
 * Replaces Org's file spelling of a moment with the words a reader says.
 *
 * `<2026-10-28 Wed 14:00-15:00>` is useful while editing and unreadable in a
 * one-line excerpt, so a preview says the same moment the document surfaces do.
 * Replacements run from the end so every earlier column remains valid.
 *
 * @param text - One line of Org.
 * @returns The line with its timestamps spoken.
 */
const speakStamps = (text: string): string => {
  let spoken = text;
  for (const stamp of [...readStamps(text)].reverse()) {
    spoken =
      spoken.slice(0, stamp.column) +
      spokenStamp(stamp) +
      spoken.slice(stamp.column + stamp.raw.length);
  }
  return spoken;
};

/**
 * Turns inline Org into the words a reader sees.
 *
 * Links keep their labels, emphasis markers disappear, and timestamps are
 * spoken. Table rows call this once per cell so the source pipes never reach
 * the screen.
 *
 * @param text - Inline Org.
 * @returns Plain inline text.
 */
const plainInline = (text: string): string => {
  const parts: string[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const at = match.index ?? 0;
    parts.push(stripEmphasis(text.slice(last, at)), match[2] ?? match[1] ?? '');
    last = at + match[0].length;
  }
  parts.push(stripEmphasis(text.slice(last)));

  return speakStamps(parts.join('')).replace(/\s+/g, ' ').trim();
};

/**
 * Turns one line of Org into the words a reader sees.
 *
 * Markup comes off: a link shows its label (an internal target shows its name),
 * emphasis markers disappear, a bullet or a checkbox keeps its words, and a
 * trailing tag is not prose.
 *
 * @param line - Line of Org.
 * @returns Plain text, or an empty string when the line was only markup.
 */
export const plainLine = (line: string): string => {
  // Where the line sits: a bullet, a checkbox, a keyword, a priority, a tag.
  const text = line
    .replace(/^(\*+)\s+/, '')
    .replace(/^(?:TODO|DONE)\s+/, '')
    .replace(/^\[#[ABC]\]\s*/, '')
    .replace(/^\s*(?:[-+*]|\d+[.)])\s+\[[ xX-]\]\s*/, '')
    .replace(/^\s*(?:[-+*]|\d+[.)])\s+/, '')
    /*
     * The trailing tag list, over the **same alphabet the headline reader
     * uses** (`TAG_PATTERN` in core): letters and digits of any script, so
     * `:读书:` is a tag in both places and not only in one.
     */
    .replace(/\s+:[\p{L}\p{N}_@#%:/-]+:\s*$/u, '');

  if (TABLE_RULE_LINE.test(text)) {
    return '';
  }

  /*
   * A row is cells, not pipes. Splitting it is what makes a table useful in an
   * excerpt: the reader sees the facts in the order the table states them and
   * never sees the file's column grammar.
   */
  if (text.trimStart().startsWith('|')) {
    return text
      .trim()
      .replace(/^\|/u, '')
      .replace(/\|$/u, '')
      .split(/(?<!\\)\|/u)
      .map((cell) => plainInline(cell.replace(/\\\|/gu, '|')))
      .filter((cell) => cell !== '')
      .join(' · ');
  }

  /*
   * The words a link shows stay **out** of the emphasis pass: an unlabelled
   * `[[orgdown://journal/entry-1]]` is a name, and stripping emphasis markers
   * from it would invent a word no file contains.
   */
  return plainInline(text);
};

/**
 * The readable text of a document, flattened to one line.
 *
 * Structure is skipped, source blocks are skipped (code is not prose), and the
 * lines that survive are joined with a space so a preview cannot contain a line
 * break that a card would render as a paragraph.
 *
 * @param text - The document's text.
 * @param skip - A line already shown above the preview — a document's own title,
 *   which a card repeats otherwise.
 * @returns One line of writing.
 */
export const readableText = (text: string, skip: string | null = null): string => {
  const wanted = skip?.trim() ?? '';
  const lines: string[] = [];
  let inBlock: 'src' | 'quote' | null = null;

  for (const line of text.split('\n')) {
    const start = /^#\+begin_(\w+)/i.exec(line.trim());
    if (start !== null) {
      inBlock = (start[1] ?? '').toLowerCase() === 'src' ? 'src' : 'quote';
      continue;
    }
    if (/^#\+end_\w+/i.test(line.trim())) {
      inBlock = null;
      continue;
    }
    if (SKIP_LINE.test(line)) {
      continue;
    }
    // A code block is not prose; a quote is.
    if (inBlock === 'src') {
      continue;
    }
    if (ATTACHMENT_ONLY_LINE.test(line)) {
      continue;
    }
    if (TABLE_RULE_LINE.test(line)) {
      continue;
    }
    /*
     * The title as the document spells it, not as the file spells it: a
     * heading `* 读完之后` and a plain line `读完之后` are the same words to
     * somebody reading, and the card above the preview already says them.
     */
    const flat = plainLine(line);
    if (flat === '' || (wanted !== '' && flat === wanted)) {
      continue;
    }
    lines.push(flat);
  }

  return lines.join(' ');
};

/**
 * Cuts a preview at a sensible place.
 *
 * Prefer a sentence, then a space, and never cut mid-word when a space is close
 * enough: a card that ends in the middle of a word looks broken rather than
 * truncated.
 *
 * @param text - Plain text.
 * @param limit - Longest preview to keep.
 * @returns The preview, with an ellipsis when something was cut.
 */
export const cutPreview = (text: string, limit: number = PREVIEW_LIMIT): string => {
  if (text.length <= limit) {
    return text;
  }

  const cut = text.slice(0, limit);
  const sentence = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('. '), cut.lastIndexOf('！'));
  const space = cut.lastIndexOf(' ');
  const at =
    sentence > limit / 2 ? sentence + 1 : space > limit * 0.6 ? space : cut.length;

  return `${text.slice(0, at).trimEnd()}…`;
};

/**
 * The one preview rule.
 *
 * @param text - The document's text.
 * @param options - A line to skip (a document's own title) and a limit.
 * @returns One line of the document, ready to show under its name.
 */
export const previewOf = (
  text: string,
  options: { readonly skip?: string | null; readonly limit?: number } = {},
): string =>
  cutPreview(readableText(text, options.skip ?? null), options.limit ?? PREVIEW_LIMIT);
