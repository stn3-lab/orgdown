/**
 * Completing a link while writing (`F-OE-009` US-OE-009.2).
 *
 * The reference syntax is exact and unforgiving —
 * `[[orgdown://note/slug][label]]` — which is fine for a machine and hopeless
 * for a person mid-sentence. So the user types `[[` and the beginning of what
 * they mean, and the note is chosen from a list: the markup is written *for*
 * them, and what they read is the title.
 *
 * Everything here is a pure function over text and a caret, so the behaviour can
 * be read and tested without an editor.
 */

import { noteReference } from '@orgdown/orgdown-core';
import { matchOf, type TargetMatch, type TitledTarget } from '@/shared/lib/text/title-match';

/** The `[[…` fragment the caret currently sits in. */
export interface LinkFragment {
  /** Text typed after `[[`, up to the caret. */
  readonly query: string;
  /** Offset of the first `[`. */
  readonly start: number;
  /** Offset of the caret, which is the end of the fragment. */
  readonly end: number;
}

/** A note a link can point at. */
export type LinkTarget = TitledTarget;

/** One note the picker offers, and which of its names answered (`ADR-0197`). */
export interface LinkMatch {
  readonly target: LinkTarget;
  /** How it matched, or `null` when there was no query to match. */
  readonly match: TargetMatch | null;
}

/** One heading a link can point at (`F-OE-009` US-OE-009.4). */
export interface LinkSection {
  /** Anchor written after `#`, from the heading or its `CUSTOM_ID`. */
  readonly anchor: string;
  /** Heading title, or the first line of a named block. */
  readonly title: string;
  /** Heading depth, so the picker can indent it under its parent. */
  readonly level: number;
  /**
   * Whether this is a heading or a named block (`ADR-0018`).
   *
   * Both are places inside the note and both are offered, but a paragraph
   * offered as if it were a heading would be a small lie about the document.
   */
  readonly kind?: 'heading' | 'block';
}

/** One line of the picker, whichever level it is showing. */
export interface LinkRow {
  /** Stable key: a slug, or a slug and an anchor. */
  readonly id: string;
  /** What the user reads. */
  readonly label: string;
  /** Secondary text: the note's slug, or nothing for a section. */
  readonly detail: string | null;
  /** Heading depth for indentation; `null` for a whole note. */
  readonly level: number | null;
}

/**
 * How far back a fragment may reach.
 *
 * A `[[` from earlier in the paragraph is not a link being typed, and without a
 * bound the menu would open on any line that ever held two brackets.
 */
const MAX_QUERY_LENGTH = 60;

/** How many notes the menu offers at once. */
export const LINK_TARGET_LIMIT = 8;

/**
 * Finds the link fragment under the caret.
 *
 * A fragment ends the moment it cannot be one any more: once the user types a
 * `]`, moves to another line, or types past the bound, the menu stops offering
 * itself. A closed link is not edited in place — it is removed and written again,
 * which is what a plain-text file deserves.
 *
 * @param text - Whole field contents.
 * @param caret - Caret offset.
 * @returns The fragment, or `null` when the caret is not inside one.
 */
export const detectLinkFragment = (text: string, caret: number): LinkFragment | null => {
  const from = Math.max(0, caret - MAX_QUERY_LENGTH);
  const before = text.slice(from, caret);
  const open = before.lastIndexOf('[[');
  if (open === -1) {
    return null;
  }

  const query = before.slice(open + 2);
  // A bracket or a newline inside means this is not a link being typed: it is
  // an existing link, or a thought that has moved on.
  if (/[\n[\]]/.test(query)) {
    return null;
  }

  return { query, start: from + open, end: caret };
};

/**
 * Narrows the notes to the ones the user is likely to mean.
 *
 * Titles come first because a title is what someone remembers: an empty query
 * offers the first few notes, and a query matching the start of a title beats
 * one matching the middle of another's.
 *
 * @param targets - Every note in the workspace.
 * @param query - What was typed after `[[`.
 * @param limit - How many to offer; defaults to {@link LINK_TARGET_LIMIT}.
 * @returns The matches, best first.
 */
export const filterLinkTargets = (
  targets: readonly LinkTarget[],
  query: string,
  limit: number = LINK_TARGET_LIMIT,
): readonly LinkMatch[] => {
  const needle = query.trim().toLowerCase();
  if (needle === '') {
    return targets.slice(0, limit).map((target) => ({ target, match: null }));
  }

  return targets
    /*
     * One ranking rule, shared with the quick switcher (`shared/lib/text/title-match`):
     * a note the picker offers for `间隔` and the switcher refuses would be two
     * ideas about what the user typed.
     */
    .map((target) => ({ target, match: matchOf(target, needle) }))
    .filter(
      (entry): entry is { readonly target: LinkTarget; readonly match: TargetMatch } =>
        entry.match !== null,
    )
    .sort((left, right) =>
      left.match.rank === right.match.rank
        ? left.target.title.localeCompare(right.target.title)
        : left.match.rank - right.match.rank,
    )
    .slice(0, limit);
};

/**
 * The markup a link to a note is written as.
 *
 * One place decides the shape, so an insertion made by the composer and one
 * made inside the editor cannot disagree about it.
 *
 * @param target - Note to point at.
 * @returns The reference, ready to write into text.
 */
export const linkInsertion = (target: LinkTarget, section?: LinkSection): string =>
  section === undefined
    ? `[[${noteReference(target.slug)}][${target.title}]]`
    : `[[${noteReference(target.slug, section.anchor)}][${target.title} › ${section.title}]]`;

/**
 * Writes the chosen note into the text.
 *
 * The fragment becomes a complete reference whose label is the note's title, and
 * the caret lands after it: the sentence stays readable, and the file holds
 * markup the parser already understands.
 *
 * @param text - Whole field contents.
 * @param fragment - Fragment to replace.
 * @param target - Note that was chosen.
 * @returns The new text, and where the caret should be.
 */
export const applyLinkTarget = (
  text: string,
  fragment: LinkFragment,
  target: LinkTarget,
): { readonly value: string; readonly caret: number } => {
  const insertion = linkInsertion(target);
  const value = `${text.slice(0, fragment.start)}${insertion}${text.slice(fragment.end)}`;

  return { value, caret: fragment.start + insertion.length };
};
