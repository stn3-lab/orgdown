/**
 * Jumping straight to a note (`F-OE-005` US-OE-005.6, AC-OE-005.5).
 *
 * The command palette answers "what can this program do"; a second list answers
 * "what have I written". A reader with a hundred notes knows the name of the one
 * they want and should not have to walk to a list page to use it.
 *
 * Everything here is arithmetic over a list and a string, so the ranking can be
 * read and tested without a browser.
 */

import { matchOf, type TargetMatch, type TitledTarget } from '@/shared/lib/text/title-match';

/** A note the switcher can open. */
export interface QuickTarget extends TitledTarget {
  /**
   * When the note was last written, or `null` when the carrier cannot say.
   *
   * The file's own time, not "when I opened it" (`ADR-0020`, `ADR-0002`): a
   * switcher needs no new store to know which note somebody was working on, and
   * a store it did not need is a store that could disagree with the files.
   */
  readonly modified: number | null;
  /**
   * Whether the workspace pins this note (`F-OE-005` US-OE-005.8).
   *
   * Optional, because the same picker answers "move this block where?" as well
   * as "jump to what?" — and the second question has no favourites to put first.
   */
  readonly pinned?: boolean;
  /**
   * Whether this note's tab was closed recently (`F-OE-005` AC-OE-005.5).
   *
   * Optional for the same reason as `pinned`: the picker also answers "where
   * should this block go", which has no session to order by.
   */
  readonly recentlyClosed?: boolean;
}

/** How many rows the switcher offers at once. */
export const QUICK_SWITCHER_LIMIT = 12;

/** One row the switcher offers, and why it is there (`ADR-0197`). */
export interface QuickMatch {
  readonly target: QuickTarget;
  /** How it matched, or `null` when nothing was typed. */
  readonly match: TargetMatch | null;
}

/**
 * Ranks the notes against what was typed.
 *
 * With nothing typed the list is ordered by **when each note was last written**:
 * opening the switcher and pressing Enter should go to the note you were just
 * working on. With a query, the shared rule decides — see
 * `shared/lib/text/title-match` — and ties fall back to the same recency and then
 * to the title, so the list does not reshuffle between keystrokes.
 *
 * The workspace's pinned notes come first, and break a tie otherwise: a favourite
 * is a note somebody said they work on, which is exactly the answer to "which of
 * these did I mean". Pinning does **not** outrank a better match — a query is a
 * question about names, and answering it with a favourite that barely matches
 * would be answering a different question.
 *
 * The notes whose tabs were **just closed** come next, in the order they were
 * closed: after shutting a note the first thing a reader wants is it back, and
 * this is the list that has it (`AC-OE-005.5`). Like a pin it only orders a list
 * — a query still wins with a better match.
 *
 * @param targets - Every note, in the order they should be offered by default.
 * @param query - What the user has typed.
 * @param limit - How many rows to offer; defaults to {@link QUICK_SWITCHER_LIMIT}.
 * @returns The matches, best first.
 */
export const rankQuickTargets = (
  targets: readonly QuickTarget[],
  query: string,
  limit: number = QUICK_SWITCHER_LIMIT,
): readonly QuickMatch[] => {
  const needle = query.trim().toLowerCase();

  /*
   * The note written most recently is the one being looked for; a note with no
   * time at all (a carrier that cannot answer) goes last rather than first —
   * "unknown" and "written in 1970" are different facts (`ADR-0020`).
   */
  const byRecency = (left: QuickTarget, right: QuickTarget): number => {
    const difference =
      (right.modified ?? Number.NEGATIVE_INFINITY) -
      (left.modified ?? Number.NEGATIVE_INFINITY);
    return difference !== 0 ? difference : left.title.localeCompare(right.title);
  };

  /** Pinned first, as a group; the two orders inside a group are unchanged. */
  const byPin = (left: QuickTarget, right: QuickTarget): number =>
    Number(right.pinned ?? false) - Number(left.pinned ?? false);

  /** Recently closed after the pinned, before everything else. */
  const byClosed = (left: QuickTarget, right: QuickTarget): number =>
    Number(right.recentlyClosed ?? false) - Number(left.recentlyClosed ?? false);

  /** What the reader did, before what the filesystem says. */
  const bySession = (left: QuickTarget, right: QuickTarget): number =>
    byPin(left, right) || byClosed(left, right);

  if (needle === '') {
    return [...targets]
      .sort((left, right) => bySession(left, right) || byRecency(left, right))
      .slice(0, limit)
      .map((target) => ({ target, match: null }));
  }

  return targets
    .map((target) => ({ target, match: matchOf(target, needle) }))
    .filter(
      (entry): entry is { readonly target: QuickTarget; readonly match: TargetMatch } =>
        entry.match !== null,
    )
    .sort((left, right) => {
      if (left.match.rank !== right.match.rank) {
        return left.match.rank - right.match.rank;
      }
      return bySession(left.target, right.target) || byRecency(left.target, right.target);
    })
    .slice(0, limit);
};
