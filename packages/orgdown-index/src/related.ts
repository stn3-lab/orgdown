/**
 * Finding what an entry is related to (`F-IA-005`).
 *
 * The point is rediscovery: the PRD's "anti-forgetting engine" is about
 * surfacing what the user wrote months ago and has since lost track of, next to
 * what they are writing now.
 *
 * Scoring is deliberately simple and explainable. A related entry is offered
 * with the reason it was chosen, because a suggestion the user cannot account
 * for is noise — and because these signals are ones the user deliberately
 * created: a tag they typed, a reference they pasted.
 */

/** Everything the scorer needs to know about one entry. */
export interface RelatedCandidate {
  readonly entryId: string;
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Tag names carried by the entry. */
  readonly tags: readonly string[];
  /** Reference targets the entry points at. */
  readonly references: readonly string[];
  /** First line, used as the snippet. */
  readonly headline: string;
}

/** A suggestion, with the reason it was made. */
export interface RelatedEntry {
  readonly entryId: string;
  readonly day: string;
  readonly headline: string;
  /** Higher means more strongly related. */
  readonly score: number;
  /** Human-readable explanation, e.g. `共同标签 #work`. */
  readonly reason: string;
}

/** Options for {@link findRelated}. */
export interface FindRelatedOptions {
  /** Maximum suggestions; defaults to three. */
  readonly limit?: number;
  /** Day used to decide what counts as "old"; defaults to today. */
  readonly today?: string;
  /** How many days must pass before an entry counts as worth resurfacing. */
  readonly staleAfterDays?: number;
}

const DEFAULT_LIMIT = 3;
const DEFAULT_STALE_AFTER_DAYS = 30;

/** Weight of one shared tag. */
const SHARED_TAG_SCORE = 3;

/** Weight of one shared reference. */
const SHARED_REFERENCE_SCORE = 2;

/** Bonus for resurfacing something the user has not seen in a while. */
const STALE_BONUS = 1;

/**
 * Counts the days between two `YYYY-MM-DD` values.
 * @param from - Earlier day.
 * @param to - Later day.
 * @returns Whole days, or `null` when either value is not a day.
 */
const daysBetween = (from: string, to: string): number | null => {
  const parse = (day: string): number | null => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    if (match === null) {
      return null;
    }
    return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  };

  const start = parse(from);
  const end = parse(to);
  if (start === null || end === null) {
    return null;
  }
  return Math.round((end - start) / (24 * 60 * 60 * 1000));
};

/** The values two lists share, in the first list's order. */
const shared = (left: readonly string[], right: readonly string[]): readonly string[] => {
  const inRight = new Set(right);
  return left.filter((value) => inRight.has(value));
};

/**
 * Suggests entries related to a target.
 *
 * @param target - The entry being read.
 * @param others - Every other entry in the workspace.
 * @param options - Limits and the staleness threshold.
 * @returns Suggestions, strongest first.
 */
export const findRelated = (
  target: RelatedCandidate,
  others: readonly RelatedCandidate[],
  options: FindRelatedOptions = {},
): readonly RelatedEntry[] => {
  const limit = options.limit ?? DEFAULT_LIMIT;
  const staleAfter = options.staleAfterDays ?? DEFAULT_STALE_AFTER_DAYS;
  const today = options.today ?? new Date().toISOString().slice(0, 10);

  const suggestions: RelatedEntry[] = [];

  for (const other of others) {
    if (other.entryId === target.entryId) {
      continue;
    }

    const sharedTags = shared(target.tags, other.tags);
    const sharedReferences = shared(target.references, other.references);
    if (sharedTags.length === 0 && sharedReferences.length === 0) {
      continue;
    }

    let score = sharedTags.length * SHARED_TAG_SCORE + sharedReferences.length * SHARED_REFERENCE_SCORE;

    const age = daysBetween(other.day, today);
    const isStale = age !== null && age >= staleAfter;
    if (isStale) {
      score += STALE_BONUS;
    }

    // Name the strongest link: a shared tag the user typed is more meaningful
    // than a shared reference they pasted, so it is what the reason leads with.
    const reason =
      sharedTags.length > 0
        ? `共同标签 ${sharedTags.map((tag) => `#${tag}`).join('、')}`
        : '引用了同一处';

    suggestions.push({
      entryId: other.entryId,
      day: other.day,
      headline: other.headline,
      score,
      reason: isStale ? `${reason} · 久未回顾` : reason,
    });
  }

  return suggestions
    .sort((left, right) => right.score - left.score || right.day.localeCompare(left.day))
    .slice(0, limit);
};
