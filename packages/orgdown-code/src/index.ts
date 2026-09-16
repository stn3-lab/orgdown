/**
 * Public surface of `@orgdown/orgdown-code`.
 *
 * One engine for the code inside a `#+BEGIN_SRC` block, however many hosts draw
 * it: the editor's decorations, the reading surface's elements, a hover
 * preview, a shared page (`ADR-0064`). What a host owns is the *styling* — the
 * class names below are the same everywhere, and each host says what
 * `text-syntax-keyword` looks like in its own medium.
 */

export { languageNameOf, ORG_LANGUAGES, orgLanguage } from './languages.ts';
export {
  cachedHighlights,
  codeHighlights,
  ensureHighlights,
  highlightsOf,
  loadCodeParser,
  prepareCodeLanguages,
  MAX_HIGHLIGHTED_CODE_CHARS,
  type CodeHighlightSpan,
} from './highlight.ts';
export { codeHtml } from './html.ts';
