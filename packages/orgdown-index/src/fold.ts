/**
 * The folded scan, and the rule it reads through.
 *
 * `foldForMatch` itself lives in `@orgdown/orgdown-core` (`ADR-0196`): a name
 * written in a link is resolved with the same folding, and the resolver cannot
 * depend on this package. Callers that only need the rule import it from core;
 * what stays here is `findFolded`, which needs the original positions a search
 * result is shown with — the reason this module exists at all.
 */
import { foldForMatch } from '@orgdown/orgdown-core';

/** Where a folded needle was found, in the **original** text. */
export interface FoldedHit {
  /** Index of the first character of the match. */
  readonly start: number;
  /** Index just past its last character. */
  readonly end: number;
}

/**
 * Finds a folded needle in a haystack, by original positions.
 *
 * The folded haystack is built once per call, together with a map from each
 * folded character back to the character it came from — NFKC can turn one
 * character into several (`ﬁ` becomes `fi`), so a position may repeat. The
 * match's end is the end of the **original** character it last touched, which is
 * what keeps a highlight from cutting a character in half.
 *
 * @param haystack - Text as it was written.
 * @param needle - The query, already folded with {@link foldForMatch}.
 * @returns Where it was found, or `null`.
 */
export const findFolded = (haystack: string, needle: string): FoldedHit | null => {
  if (needle === '') {
    return null;
  }

  let folded = '';
  /** Folded index → the original index its character began at. */
  const origins: number[] = [];
  let origin = 0;
  for (const character of haystack) {
    const asFolded = foldForMatch(character);
    for (let offset = 0; offset < asFolded.length; offset += 1) {
      origins.push(origin);
    }
    folded += asFolded;
    origin += character.length;
  }

  const at = folded.indexOf(needle);
  if (at === -1) {
    return null;
  }
  const start = origins[at] ?? 0;
  const lastOrigin = origins[at + needle.length - 1] ?? start;
  // The last original character the match touched, whole: NFKC may have turned
  // it into several folded ones, and half a character is not a highlight.
  const lastCharacter = [...haystack.slice(lastOrigin)][0] ?? '';
  return { start, end: lastOrigin + lastCharacter.length };
};
