import {
  readTodoKeywords,
  tokenizeOrgLine,
  type OrgTokenKind,
  type TodoKeywordSet,
} from '@orgdown/orgdown-core';

/** A token's absolute position within a document. */
export interface TokenRange {
  readonly from: number;
  readonly to: number;
  readonly kind: OrgTokenKind;
}

/**
 * Collects the syntax tokens of a stretch of text.
 *
 * Line offsets are the easy thing to get wrong: a token at column 4 of the
 * third line sits at a different absolute offset, and an off-by-one paints the
 * wrong characters. Doing the arithmetic once, in a pure function, keeps it out
 * of the editor plugin.
 *
 * @param text - Text to scan.
 * @param keywords - Keywords to highlight, when the caller already read them.
 *   A document's own `#+TODO:` line may be scrolled out of view, and reading
 *   the keywords from the visible slice would then paint a custom keyword as
 *   prose (`ADR-0024`).
 * @returns Token ranges in ascending order.
 */
export const collectTokenRanges = (
  text: string,
  keywords?: TodoKeywordSet,
): readonly TokenRange[] => {
  const ranges: TokenRange[] = [];
  let lineStart = 0;
  /*
   * The document's own keywords, read once for the whole text (`ADR-0024`).
   *
   * A file that declares `#+TODO: NEXT | DONE` means NEXT is a state; the task
   * list reads it that way, and an editor that painted only `TODO` would be the
   * one reader disagreeing with the file. Reading per line would be the same
   * answer for ten thousand times the work.
   */
  const declared = keywords ?? readTodoKeywords(text);

  for (const line of text.split('\n')) {
    for (const token of tokenizeOrgLine(line, declared)) {
      ranges.push({
        from: lineStart + token.start,
        to: lineStart + token.end,
        kind: token.kind,
      });
    }
    // +1 for the newline that split it away.
    lineStart += line.length + 1;
  }

  return ranges;
};
