/**
 * What sits next to a set of documents (`F-IA-003` concept expansion).
 *
 * Search is a substring scan: it finds the documents that spell the query and
 * nothing else. That is the wrong shape for "what have I written about this",
 * because the note from three months ago that says it in completely different
 * words is exactly what a second brain is for.
 *
 * Reaching it does not need an embedding: the user already drew the edges. A
 * tag they typed, a reference they pasted, a link they made — those are the
 * connections they meant, and the documents on the other end of them are the
 * candidates. What decides relevance among those candidates is not arithmetic
 * but judgement, so this module only *offers* them, with the strength of the
 * connection as a number and the shared vocabulary as names; the agent that
 * reads them decides who is in.
 */

/** One document the expansion can reach. */
export interface NeighbourhoodDocument {
  /** Namespaced id: `note:<slug>` or `journal:<id>`. */
  readonly id: string;
  /** Note title, or the first line of an entry. */
  readonly title: string;
  /** Local day, `YYYY-MM-DD`, or `''` for a note. */
  readonly day: string;
  /** Tags the document carries. */
  readonly tags: readonly string[];
  /** Namespaced ids this document points at. */
  readonly targets: readonly string[];
  /** Namespaced ids of the documents that point at this one. */
  readonly backlinks: readonly string[];
}

/** One reached document, with what it was reached by. */
export interface Neighbour {
  readonly id: string;
  /** Higher means more strongly connected. */
  readonly score: number;
  /** Tags it shares with the seeds, in the seed's order. */
  readonly sharedTags: readonly string[];
  /** Whether a link runs between it and a seed, in either direction. */
  readonly linked: boolean;
}

/** Options for {@link findNeighbourhood}. */
export interface NeighbourhoodOptions {
  /**
   * How many to offer.
   *
   * Small on purpose: these are documents that do **not** contain the query, so
   * every one of them is a guess. A short list the agent can read carefully
   * beats a long one it skims.
   */
  readonly limit?: number;
}

/** Weight of a link between the candidate and a seed. */
const LINK_SCORE = 3;

/** Weight of one shared tag. */
const SHARED_TAG_SCORE = 3;

/** Weight of one target both documents point at. */
const SHARED_TARGET_SCORE = 2;

const DEFAULT_LIMIT = 12;

/**
 * Finds the documents next to a set of seeds.
 *
 * @param seeds - Namespaced ids of the documents the search already found.
 * @param documents - Every document in the workspace.
 * @param options - How many to offer.
 * @returns Candidates, strongest first; documents with no connection are absent.
 */
export const findNeighbourhood = (
  seeds: readonly string[],
  documents: readonly NeighbourhoodDocument[],
  options: NeighbourhoodOptions = {},
): readonly Neighbour[] => {
  const seedIds = new Set(seeds);
  if (seedIds.size === 0) {
    return [];
  }

  const byId = new Map(documents.map((document) => [document.id, document]));
  const seedTags = new Set(
    [...seedIds].flatMap((id) => byId.get(id)?.tags ?? []),
  );
  const seedTargets = new Set(
    [...seedIds].flatMap((id) => byId.get(id)?.targets ?? []),
  );
  /** What the seeds point at, so a link counts even if only one end reports it. */
  const pointedAtBySeeds = seedTargets;

  const neighbours: Neighbour[] = [];
  for (const document of documents) {
    if (seedIds.has(document.id)) {
      continue;
    }

    const linked =
      document.targets.some((target) => seedIds.has(target)) ||
      document.backlinks.some((source) => seedIds.has(source)) ||
      pointedAtBySeeds.has(document.id);
    const sharedTags = document.tags.filter((tag) => seedTags.has(tag));
    const sharedTargets = document.targets.filter((target) => seedTargets.has(target));

    if (!linked && sharedTags.length === 0 && sharedTargets.length === 0) {
      continue;
    }

    neighbours.push({
      id: document.id,
      score:
        (linked ? LINK_SCORE : 0) +
        sharedTags.length * SHARED_TAG_SCORE +
        sharedTargets.length * SHARED_TARGET_SCORE,
      sharedTags,
      linked,
    });
  }

  return neighbours
    .sort((left, right) => right.score - left.score || left.id.localeCompare(right.id))
    .slice(0, options.limit ?? DEFAULT_LIMIT);
};
