import { escapeHtml } from './escape.ts';
import { codeHighlights } from './highlight.ts';
import { languageNameOf } from './languages.ts';

/**
 * A source block's contents, drawn as the language it named (`ADR-0064`).
 *
 * The exported page is the third host of the same engine the editor and the
 * reading surface use: the spans come from `@lezer` grammars, the class names
 * come from this package, and the *styling* comes from whoever is drawing —
 * Tailwind utilities on screen, a stylesheet in a published file.
 *
 * @param argument - Everything after `#+BEGIN_SRC`.
 * @param code - The block's contents, exactly as written.
 * @returns The HTML for the block's contents, escaped and wrapped in spans.
 */
export const codeHtml = (argument: string, code: string): string => {
  const language = languageNameOf(argument);
  if (language === null) {
    return escapeHtml(code);
  }

  /*
   * The argument, not the name: "Emacs Lisp" has a space in it, and the reader
   * of an argument takes the first word as the language (`languageNameOf`).
   * Passing the name back in would ask for a language called `Emacs`.
   */
  const spans = codeHighlights(argument, code);
  if (spans === null) {
    // The grammar has not been loaded — an export that has not prepared its
    // languages still produces a correct document, just without colour.
    return escapeHtml(code);
  }

  const out: string[] = [];
  let at = 0;
  for (const span of spans) {
    if (span.from > at) {
      out.push(escapeHtml(code.slice(at, span.from)));
    }
    out.push(`<span class="${span.classes}">${escapeHtml(code.slice(span.from, span.to))}</span>`);
    at = span.to;
  }
  if (at < code.length) {
    out.push(escapeHtml(code.slice(at)));
  }
  return out.join('');
};
