/**
 * Comparing text the way somebody typed it (`F-IA-003`, `ADR-0171`).
 *
 * A comparison that matches characters exactly fails for reasons the reader
 * cannot see: a phrase typed with a space does not match the same phrase written
 * without one, a full-width character is a different character from its
 * half-width twin, and an exported file may hold either. For a product whose
 * notes are mostly Chinese this is not an edge case: an IME inserts the space,
 * and `：`/`:` are two keys that look alike.
 *
 * So matching happens on a **folded** form: Unicode-normalised (NFKC, which maps
 * full-width forms, digits and compatibility characters onto their ordinary
 * ones), lower-cased, with whitespace removed. Nothing about the folded form is
 * ever shown: it exists to answer "is this the same text", and where a position
 * matters the caller maps back (`findFolded` in `@orgdown/orgdown-index`).
 *
 * What it deliberately is not: a fuzzy matcher in the typo sense. Edit distance
 * would make `间隔重复` match `间隔重量`, and a search that returns documents
 * nobody can explain is worse than one that returns none (`ADR-0002`: a derived
 * thing must be explainable from the text).
 *
 * The rule lives here, in the plain-text package, because more than the search
 * needs it: a **name written in a link** is resolved with the same folding
 * (`ADR-0196`), and a second copy of this line is how the two would come to
 * disagree about what "the same name" means.
 */

/**
 * The form two pieces of text are compared in.
 *
 * @param text - Text as it was written.
 * @returns NFKC-normalised, lower-cased, with whitespace removed.
 */
export const foldForMatch = (text: string): string =>
  text.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
