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

/** One footnote written in a document, at the place it is cited. */
export interface FootnoteReference {
  /** Label the reference names, or `''` for the anonymous inline form. */
  readonly label: string;
  /** Definition text, or the text carried by an inline reference. */
  readonly text: string;
  /** Whether the text was written inside the reference itself. */
  readonly inline: boolean;
  /** Whether a named reference has a definition somewhere in the document. */
  readonly hasDefinition: boolean;
  /** Zero-based character offset in the document where the reference starts. */
  readonly index: number;
  /** Zero-based line holding the reference. */
  readonly line: number;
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

/**
 * Reads every footnote citation in a document.
 *
 * A definition line describes a footnote; it is not a second citation. Named
 * definitions are collected first so a reference can carry their text, then
 * the remaining lines are scanned in document order. Continuation lines that
 * belong to a definition are omitted from the scan as well.
 *
 * @param text - Complete Org document.
 * @returns Footnotes at the lines that cite them.
 */
export const footnoteReferencesIn = (text: string): readonly FootnoteReference[] => {
  const lines = text.split('\n');
  const definitions = new Map<string, string>();
  const definitionLines = new Set<number>();

  for (let line = 0; line < lines.length; line += 1) {
    const definition = parseFootnoteDefinition(lines[line] ?? '');
    if (definition === null) {
      continue;
    }

    definitionLines.add(line);
    const body = definition.text === '' ? [] : [definition.text];
    let next = line + 1;
    while (next < lines.length) {
      const continuation = lines[next] ?? '';
      if (continuation.trim() === '' || !/^[ \t]+/u.test(continuation)) {
        break;
      }
      if (parseFootnoteDefinition(continuation) !== null) {
        break;
      }
      definitionLines.add(next);
      body.push(continuation.trim());
      next += 1;
    }
    if (!definitions.has(definition.label)) {
      definitions.set(definition.label, body.join(' '));
    }
    line = next - 1;
  }

  const references: FootnoteReference[] = [];
  let lineOffset = 0;
  for (let line = 0; line < lines.length; line += 1) {
    const source = lines[line] ?? '';
    if (!definitionLines.has(line)) {
      const pattern = footnotePattern();
      for (const match of source.matchAll(pattern)) {
        const label = match[1] ?? '';
        const inline = match[2] !== undefined;
        const definition = definitions.get(label);
        references.push({
          label,
          text: inline ? (match[2] ?? '').trim() : (definition ?? ''),
          inline,
          hasDefinition: inline || definition !== undefined,
          index: lineOffset + (match.index ?? 0),
          line,
        });
      }
    }
    lineOffset += source.length + 1;
  }

  return references;
};
