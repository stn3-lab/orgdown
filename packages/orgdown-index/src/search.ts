/**
 * Keyword search over documents (`F-IA-003`).
 *
 * The honest baseline: a substring scan that also says *where* it matched, so a
 * result list can show the reader the line rather than making them open the
 * document to find out why it is there. Semantic ranking is the goal in the PRD;
 * this is the floor it has to beat, and it is derived data — the text itself is
 * untouched (ADR-0002).
 *
 * It compares **folded** text rather than characters (`fold.ts`): case, the
 * difference between full-width and half-width, and whitespace are all things
 * that differ between what somebody typed and what a document holds, and a scan
 * that fails for a reason the reader cannot see is a scan that lies about the
 * workspace. What is shown is still the text as written — the match's positions
 * are mapped back before the snippet is cut.
 */

import { foldForMatch } from '@orgdown/orgdown-core';
import { findFolded } from './fold.ts';

/** A document a search can look inside. */
export interface SearchableDocument {
  /** Stable identifier, carried back so a caller can open the result. */
  readonly id: string;
  /** Title or first line, shown as the result's heading. */
  readonly title: string;
  /** Body text to scan. */
  readonly text: string;
}

/** One document that matched, together with the line that matched. */
export interface DocumentMatch {
  /** Identifier of the matching document. */
  readonly id: string;
  /** Its title. */
  readonly title: string;
  /**
   * The matching line, trimmed.
   *
   * Empty when only the title matched, because inventing a snippet would be
   * worse than showing none.
   */
  readonly snippet: string;
}

/** Longest snippet we will produce, in characters. */
export const MAX_SNIPPET_LENGTH = 80;

/**
 * Cuts a line down to a readable window around the match.
 *
 * A snippet that starts at the beginning of a long line can cut off the very
 * thing that matched, which makes the result look wrong rather than truncated.
 *
 * @param line - Full line.
 * @param matchIndex - Where the query was found within it.
 * @returns The snippet, with ellipses where text was removed.
 */
const snippetAround = (line: string, matchIndex: number): string => {
  const trimmedStart = line.trimStart();
  const index = matchIndex - (line.length - trimmedStart.length);
  if (trimmedStart.length <= MAX_SNIPPET_LENGTH) {
    return trimmedStart.trimEnd();
  }

  const half = Math.floor(MAX_SNIPPET_LENGTH / 2);
  const start = Math.max(0, Math.min(index - half, trimmedStart.length - MAX_SNIPPET_LENGTH));
  const window = trimmedStart.slice(start, start + MAX_SNIPPET_LENGTH).trim();
  return `${start > 0 ? '…' : ''}${window}${start + MAX_SNIPPET_LENGTH < trimmedStart.length ? '…' : ''}`;
};

/**
 * Finds documents matching a query.
 *
 * @param documents - Documents to scan.
 * @param query - Free text; matched case-insensitively.
 * @param limit - Maximum matches; defaults to {@link DEFAULT_SEARCH_LIMIT}.
 * @returns Matches in document order.
 */
export const searchDocuments = (
  documents: readonly SearchableDocument[],
  query: string,
  limit: number = DEFAULT_SEARCH_LIMIT,
): readonly DocumentMatch[] => {
  const needle = foldForMatch(query);
  if (needle === '' || limit <= 0) {
    return [];
  }

  const matches: DocumentMatch[] = [];
  for (const document of documents) {
    if (matches.length >= limit) {
      break;
    }

    if (foldForMatch(document.title).includes(needle)) {
      matches.push({ id: document.id, title: document.title, snippet: '' });
      continue;
    }

    /*
     * The whole body is folded once and the match's position mapped back, rather
     * than folding every line: a phrase typed with a space may be written across
     * a line break, and a scan that stopped at the newline would say the
     * document does not contain it.
     */
    const hit = findFolded(document.text, needle);
    if (hit === null) {
      continue;
    }

    const lineStart = document.text.lastIndexOf('\n', hit.start - 1) + 1;
    const lineEnd = document.text.indexOf('\n', hit.start);
    const line = document.text.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
    matches.push({
      id: document.id,
      title: document.title,
      snippet: snippetAround(line, hit.start - lineStart),
    });
  }

  return matches;
};

/** Default cap on matches, so a broad query cannot flood a list. */
export const DEFAULT_SEARCH_LIMIT = 20;
