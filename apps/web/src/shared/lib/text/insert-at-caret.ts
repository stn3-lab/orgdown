/**
 * Puts a snippet where the caret is, as a plain text edit.
 *
 * Kept out of the component because it is the part with off-by-one bugs: a
 * replacement over a selection, a snippet that needs a surrounding space, and a
 * caret that has to end up after what was inserted rather than inside it.
 */

/** The result of an insertion. */
export interface Insertion {
  /** The new text. */
  readonly text: string;
  /** Where the caret belongs afterwards. */
  readonly caret: number;
}

/**
 * Wraps a snippet in the spaces it needs to stay what it is.
 *
 * A space is added on either side when the neighbouring character would
 * otherwise run into the snippet, so a link pasted mid-sentence stays a link in
 * Org rather than becoming part of the word. It is a separate function because
 * two callers need the same rule with different machinery: one edits a string it
 * holds (a composer's draft), and one hands the text to an editor that owns the
 * document and its undo history (`F-CI-002`, `ADR-0080`).
 *
 * @param before - Text already written before the caret.
 * @param after - Text after the selection.
 * @param snippet - Text to insert.
 * @returns The snippet, with the spaces it is owed.
 */
export const spacedSnippet = (before: string, after: string, snippet: string): string => {
  const prefix = before !== '' && !/\s$/u.test(before) ? ' ' : '';
  const suffix = after !== '' && !/^\s/u.test(after) ? ' ' : '';
  return `${prefix}${snippet}${suffix}`;
};

/**
 * Inserts a snippet at a caret or over a selection.
 *
 * @param value - Current text.
 * @param start - Selection start.
 * @param end - Selection end.
 * @param snippet - Text to insert.
 * @returns The new text and caret position.
 */
export const insertAtCaret = (
  value: string,
  start: number,
  end: number,
  snippet: string,
): Insertion => {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const inserted = spacedSnippet(before, after, snippet);

  return { text: `${before}${inserted}${after}`, caret: before.length + inserted.length };
};
