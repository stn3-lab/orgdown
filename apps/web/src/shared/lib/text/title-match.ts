/**
 * How well a title answers what somebody typed.
 *
 * Two surfaces ask this question — the `[[` link picker while writing
 * (`F-OE-009`) and the quick switcher (`F-OE-005` US-OE-005.6) — and they must
 * not answer it differently: a note that the picker offers for `间隔` and the
 * switcher refuses would be two ideas about what the user typed.
 *
 * The rule is the one the picker has always had, and it is about *what a person
 * remembers*: the beginning of a title first, then the beginning of the slug (a
 * slug is the file's own name for the note), then a match anywhere in the title,
 * then anywhere in the slug. Matching is case-insensitive substring rather than
 * fuzzy subsequence — for titles written in Chinese, "fuzzy" mostly means the
 * user's fingers, and offering every note whose characters happen to appear in
 * order is a list nobody reads.
 *
 * It compares **folded** text (`foldForMatch`, `ADR-0171`):
 * an input method leaves spaces inside Chinese words, and full-width characters
 * are different characters from half-width ones — so 「间隔 重复」 used to find
 * nothing on a surface whose whole job is finding a note by name (`ADR-0179`).
 * Folding both sides is the same rule the workspace search follows, which is why
 * the picker, the switcher and the search box agree about what a name is.
 */

import { foldForMatch } from '@orgdown/orgdown-index';

/** Something with a title and a slug, which is what both surfaces rank. */
export interface TitledTarget {
  /** Note slug, e.g. `间隔重复`. */
  readonly slug: string;
  /** Note title, which is what the user reads. */
  readonly title: string;
  /**
   * The other names the note answers to (`ADR-0196`).
   *
   * Optional because these two surfaces are also handed lists that are not the
   * workspace's notes (a block being moved, a note being linked to). Absent and
   * empty mean the same thing here: nothing else to match.
   */
  readonly aliases?: readonly string[];
}

/** The best rank, for a title whose beginning is what was typed. */
export const TITLE_STARTS = 0;
/**
 * The beginning of an **alias** — a name somebody gave the note on purpose.
 *
 * Above the slug, because a slug is the file name this application derives and
 * an alias is a word a person chose: when `SR` is what they typed, the note they
 * taught that abbreviation to is the one they mean, before a file that happens to
 * be called `sr…`.
 */
export const ALIAS_STARTS = 1;
/** The beginning of the slug, which is the file's own name for the note. */
export const SLUG_STARTS = 2;
/** A match anywhere in the title. */
export const TITLE_CONTAINS = 3;
/** A match anywhere in an alias. */
export const ALIAS_CONTAINS = 4;
/** A match anywhere in the slug. */
export const SLUG_CONTAINS = 5;

/** Which name of a target answered the query. */
export type MatchVia = 'title' | 'alias' | 'slug';

/** How a target matched, and which of its names did it. */
export interface TargetMatch {
  /** Where it ranks; lower is better. */
  readonly rank: number;
  /** The kind of name that matched. */
  readonly via: MatchVia;
  /**
   * The name itself, as the note spells it.
   *
   * Carried so a row can say **why** it is in the list — a note offered for a
   * word its title does not contain is a puzzle unless the row shows the alias
   * that matched.
   */
  readonly name: string;
}

/**
 * Matches one target against a query, and says which name answered.
 *
 * @param target - Note to match.
 * @param query - What was typed.
 * @returns The match, or `null` when no name matches.
 */
export const matchOf = (target: TitledTarget, query: string): TargetMatch | null => {
  const needle = foldForMatch(query);
  if (needle === '') {
    return null;
  }

  const title = foldForMatch(target.title);
  if (title.startsWith(needle)) {
    return { rank: TITLE_STARTS, via: 'title', name: target.title };
  }
  for (const alias of target.aliases ?? []) {
    if (foldForMatch(alias).startsWith(needle)) {
      return { rank: ALIAS_STARTS, via: 'alias', name: alias };
    }
  }
  const slug = foldForMatch(target.slug);
  if (slug.startsWith(needle)) {
    return { rank: SLUG_STARTS, via: 'slug', name: target.slug };
  }
  if (title.includes(needle)) {
    return { rank: TITLE_CONTAINS, via: 'title', name: target.title };
  }
  for (const alias of target.aliases ?? []) {
    if (foldForMatch(alias).includes(needle)) {
      return { rank: ALIAS_CONTAINS, via: 'alias', name: alias };
    }
  }
  return slug.includes(needle) ? { rank: SLUG_CONTAINS, via: 'slug', name: target.slug } : null;
};

/**
 * Ranks one target against a query.
 *
 * @param target - Note to rank.
 * @param query - What was typed.
 * @returns A rank where lower is better, or `null` when it does not match.
 */
export const titleRank = (target: TitledTarget, query: string): number | null => {
  return matchOf(target, query)?.rank ?? null;
};
