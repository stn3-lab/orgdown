import { linkAtOffset, namedBlockNames, tokenizeOrgLine } from '@orgdown/orgdown-core';
import { classifyLink, type LinkAction } from '@/shared/lib/org/classify-link';

/**
 * What the caret is standing in, when that is something to act on.
 *
 * Two things in a document are places to go rather than text to write: a link,
 * and a `((name))` reference to a block. The reading surface drew both as
 * ordinary buttons; one editing surface cannot, because a plain click has to
 * place the caret (`ADR-0289`) — so the page offers the action where the caret
 * is, and the rule for finding one lives here rather than in the page.
 */
export type CaretAction =
  | { readonly kind: 'link'; readonly action: NonNullable<LinkAction> }
  | { readonly kind: 'block'; readonly name: string };

/**
 * Finds the link or block reference under the caret.
 *
 * Edges count, the same way `linkAtOffset` counts them for a click: a caret
 * just inside the closing bracket is still in the link, and a caret just
 * outside it is prose.
 *
 * @param text - The whole document, so the line around the caret can be read.
 * @param caret - Caret offset within the document.
 * @returns What is there, or `null` for plain text — including a link the
 *   application will not follow, and a bare name this document's own `#+NAME:`
 *   claimed (`ADR-0018`), which is a block rather than another document.
 */
export const caretActionAt = (text: string, caret: number): CaretAction | null => {
  if (caret < 0 || caret > text.length) {
    return null;
  }
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1;
  const lineBreak = text.indexOf('\n', caret);
  const line = text.slice(lineStart, lineBreak === -1 ? text.length : lineBreak);
  const offset = caret - lineStart;

  const link = linkAtOffset(line, offset);
  if (link !== null) {
    const action = classifyLink(link.target);
    if (action === null) {
      return null;
    }
    if (action.kind === 'name' && namedBlockNames(text).has(action.name)) {
      return null;
    }
    return { kind: 'link', action };
  }

  const token = tokenizeOrgLine(line).find(
    (candidate) =>
      candidate.kind === 'block-reference' &&
      candidate.start <= offset &&
      offset <= candidate.end,
  );
  if (token === undefined) {
    return null;
  }
  return { kind: 'block', name: line.slice(token.start + 2, token.end - 2) };
};
