/**
 * Org footnotes (`F-OI-001`).
 *
 * Three shapes, all of which appear in real documents and all of which the
 * fixture corpus covers:
 *
 * ```org
 * A sentence with a reference[fn:1].
 * [fn:1] The definition, at the start of a line.
 * An inline definition[fn:: written where it is cited].
 * ```
 *
 * Reading them is shared; rendering them is not, because HTML wants a numbered
 * list of links and Markdown wants `[^1]`.
 */

/** A definition, wherever it was written. */
export interface FootnoteDefinition {
  /**
   * Label the definition answers to.
   *
   * Empty for the inline form (`[fn:: text]`), which has no name of its own —
   * the caller generates one, because numbering anonymous notes is a rendering
   * decision.
   */
  readonly label: string;
  /** The text. */
  readonly text: string;
}

/**
 * Builds a matcher for references and inline definitions.
 *
 * A factory rather than a shared constant: a `/g` regular expression carries
 * `lastIndex` between calls, and one shared instance would skip matches in the
 * second document it ever saw.
 *
 * @returns A fresh global matcher.
 */
export const footnotePattern = (): RegExp => /\[fn:([^\]\s:]*)(?::([^\]]*))?\]/g;

/** A definition written at the start of a line, e.g. `[fn:1] The text.`. */
const DEFINITION_LINE = /^\s*\[fn:([^\]\s:]*)\](?:\s+([\s\S]*))?$/;

/**
 * Reads a line-start definition.
 *
 * The inline form (`[fn:: text]`) is not one of these: it is a reference that
 * carries its own text, and the label pattern here deliberately excludes the
 * colon that would make it look like one.
 *
 * @param line - Line to read.
 * @returns The definition, or `null` when the line is not one.
 */
export const parseFootnoteDefinition = (line: string): FootnoteDefinition | null => {
  const match = DEFINITION_LINE.exec(line);
  if (match === null) {
    return null;
  }

  return { label: match[1] as string, text: (match[2] ?? '').trim() };
};
