/**
 * Highlighting for the code inside a `#+BEGIN_SRC` block.
 *
 * One engine for every surface that draws a source block: the editor turns a
 * span into a CodeMirror decoration and the reading surface turns it into an
 * element. What a host owns is the *styling* — the class names below are the
 * same everywhere, and each host says what `text-syntax-keyword` looks like in
 * its own medium.
 *
 * Only the two entry points the application uses are public. The language
 * registry and the span computation stay internal so host code cannot depend on
 * a grammar's loading strategy.
 */

export { cachedHighlights, ensureHighlights, type CodeHighlightSpan } from './highlight.ts';
