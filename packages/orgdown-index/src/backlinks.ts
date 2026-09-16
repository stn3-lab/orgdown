/**
 * The link graph (`F-OE-009`).
 *
 * A backlink answers "what points at this?". It is derived data: the references
 * themselves live in the text, and this index is a lookup built over them, so
 * losing it costs only the time to rebuild.
 */

/** A document and the ids it points at. */
export interface IndexedLinks {
  /** Stable identifier of the document. */
  readonly id: string;
  /**
   * Ids this document references.
   *
   * Already extracted by the caller: turning text into ids is parsing, which
   * belongs to `@orgdown/orgdown-core`. This package only maps ids to lookups.
   */
  readonly targets: readonly string[];
}

/** Lookup from a target id to the documents that reference it. */
export interface BacklinkIndex {
  /**
   * Documents referencing a target.
   * @param targetId - Target identifier.
   * @returns Source ids, in first-seen order; empty when nothing references it.
   */
  backlinksFor(targetId: string): readonly string[];
  /**
   * How many documents reference a target.
   * @param targetId - Target identifier.
   */
  countFor(targetId: string): number;
  /** Total number of source-to-target links held. */
  readonly size: number;
}

/**
 * Builds the graph.
 *
 * A document that references itself is not a backlink — it is a self-mention,
 * and counting it would make every entry look referenced.
 *
 * @param documents - Documents and their targets.
 * @returns The index.
 */
export const buildBacklinkIndex = (documents: readonly IndexedLinks[]): BacklinkIndex => {
  const incoming = new Map<string, string[]>();
  let size = 0;

  for (const document of documents) {
    // A document that mentions the same target twice is still one backlink.
    const seen = new Set<string>();
    for (const target of document.targets) {
      if (target === document.id || seen.has(target)) {
        continue;
      }
      seen.add(target);
      size += 1;

      const sources = incoming.get(target);
      if (sources === undefined) {
        incoming.set(target, [document.id]);
      } else {
        sources.push(document.id);
      }
    }
  }

  return {
    backlinksFor: (targetId) => incoming.get(targetId) ?? [],
    countFor: (targetId) => incoming.get(targetId)?.length ?? 0,
    size,
  };
};
