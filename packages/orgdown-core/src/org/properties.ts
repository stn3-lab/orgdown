/**
 * The properties a document carries (`F-OE-014` US14.2).
 *
 * Org keeps machine-written metadata in two places, and the difference between
 * them is only where they sit: a `#+KEY: value` line in the preamble belongs to
 * the file, and a `:KEY: value` line inside a `:PROPERTIES:` drawer belongs to
 * the headline it follows. Both are read here into one flat map, because a
 * question like "what did I capture from Safari" should not have to know which
 * of the two the answer was written in.
 *
 * Keys are reported **as they were written**. Org writes them in upper case by
 * convention and people do not always keep the convention, so callers compare
 * case-insensitively rather than this module deciding that two spellings are
 * one key.
 *
 * Reading goes through {@link parseOrgDocument} rather than a second scanner of
 * its own: the drawer rules — terminated, at the top of a body, indentation
 * allowed — are the structural parser's, and a second implementation would
 * eventually disagree with it (`ADR-0013`).
 */

import { parseOrgDocument } from './document.ts';

/** Matches a preamble keyword such as `#+TITLE: 2026-09-14`. */
const KEYWORD_PATTERN = /^\s*#\+([A-Za-z0-9_]+):\s*(.*)$/;

/**
 * Reads every property a document text carries.
 *
 * A property with an empty value is kept: "this document says `:STATUS:`" is a
 * fact, and dropping it would make a query for the key behave differently from
 * a query for one of its values. Later occurrences of the same key replace
 * earlier ones, matching how Org itself resolves a drawer, and the file-level
 * keywords are read first so an entry that repeats `:TITLE:` wins inside its
 * own drawer.
 *
 * @param text - Document text: a note file, an entry's content, or any Org text.
 * @returns Property names and values, as written.
 */
export const readDocumentProperties = (text: string): ReadonlyMap<string, string> => {
  const document = parseOrgDocument(text);
  const properties = new Map<string, string>();

  for (const line of document.preamble) {
    const match = KEYWORD_PATTERN.exec(line);
    if (match !== null) {
      properties.set(match[1] as string, (match[2] as string).trim());
    }
  }

  for (const heading of document.headings) {
    for (const [key, value] of heading.properties) {
      properties.set(key, value);
    }
  }

  return properties;
};
