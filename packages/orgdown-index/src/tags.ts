/**
 * The tag vocabulary (`F-OE-010`).
 *
 * Derived, like every index here: tags live in the text as `#tag` or `:tag:`,
 * and this module answers the question a user actually has — "what tags do I
 * use, and where?" — without becoming a second place tags are stored.
 */

/**
 * A tag as found in a block.
 *
 * Structurally the same as `OrgTagToken` in `@orgdown/orgdown-core`; declaring
 * it here keeps this package free of a dependency on core.
 */
export interface IndexedTag {
  /** Bare tag name, e.g. `work`. */
  readonly name: string;
  /** The spelling found in the text, e.g. `#work`. */
  readonly token: string;
}

/** A block and the tags it carries. */
export interface TagSource {
  /** Stable identifier of the block. */
  readonly entryId: string;
  readonly tags: readonly IndexedTag[];
}

/** One tag and how widely it is used. */
export interface TagSummary {
  readonly name: string;
  /**
   * A spelling to search for.
   *
   * Carried so a filter can search for text that is really in the journal:
   * searching `#work` would miss an entry that spells it `:work`, and the
   * index is the only place that knows which spelling a tag actually used.
   */
  readonly token: string;
  /** Number of entries carrying the tag. */
  readonly count: number;
}

/** The vocabulary of a workspace. */
export interface TagIndex {
  /** Tags, most used first, then alphabetically. */
  readonly tags: readonly TagSummary[];
  /** Number of distinct tags. */
  readonly size: number;
}

/**
 * Builds the vocabulary.
 *
 * A tag used twice in one entry counts once: the number answers "how many
 * entries is this about", which is what makes it useful for sorting.
 *
 * @param sources - Blocks and their tags.
 * @returns The index.
 */
export const buildTagIndex = (sources: readonly TagSource[]): TagIndex => {
  const counts = new Map<string, { token: string; count: number }>();

  for (const source of sources) {
    const seen = new Set<string>();
    for (const tag of source.tags) {
      if (seen.has(tag.name)) {
        continue;
      }
      seen.add(tag.name);

      const existing = counts.get(tag.name);
      if (existing === undefined) {
        counts.set(tag.name, { token: tag.token, count: 1 });
      } else {
        existing.count += 1;
      }
    }
  }

  const tags = [...counts.entries()]
    .map(([name, { token, count }]): TagSummary => ({ name, token, count }))
    // Alphabetical order breaks ties so the list does not reshuffle between
    // rebuilds of equal counts.
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name));

  return { tags, size: tags.length };
};

/**
 * One tag in the vocabulary's own tree (`F-OE-010`).
 *
 * A tag's name is a path — `读书/技术` — and a flat list of paths makes a reader
 * decode the same prefix over and over to see that two tags belong together.
 * The tree is that structure, with the number each row needs.
 */
export interface TagNode {
  /** Full path, e.g. `读书/技术`. */
  readonly name: string;
  /** The last segment, which is what a row shows. */
  readonly segment: string;
  /**
   * Entries carrying exactly this tag.
   *
   * Zero for a namespace nobody wrote: `#读书/技术` puts `读书` in the tree even
   * if no entry ever says just `读书`, and a row claiming otherwise would be
   * inventing a count.
   */
  readonly own: number;
  /**
   * Entries carrying this tag or anything written under it.
   *
   * This is the number a row shows, because it is what following the tag finds:
   * `tag:读书` matches `读书` and `读书/技术` alike — a prefix is not a path, so
   * it does not reach `读书笔记` (`F-OE-014`).
   */
  readonly total: number;
  /** Tags written under this one. */
  readonly children: readonly TagNode[];
}

/** A node being built: totals are added up once the shape is known. */
interface TagBranch {
  readonly name: string;
  readonly segment: string;
  own: number;
  readonly children: TagBranch[];
}

/**
 * Builds the vocabulary as a tree.
 *
 * Every segment of every tag becomes a row, including the ones nobody wrote: a
 * namespace is how the user grouped their tags, and hiding it would put
 * `读书/技术` at the top level as though it were a word of its own.
 *
 * Counts are **roll-ups** — a parent's number is its own entries plus everything
 * written under it — because that is what following the row finds. Order is by
 * that count and then by name, the rule the flat list already uses, so a rebuild
 * of equal counts does not reshuffle the list.
 *
 * @param summaries - The vocabulary, as {@link buildTagIndex} reports it.
 * @returns The top-level tags, each with the tags written under it.
 */
export const buildTagTree = (summaries: readonly TagSummary[]): readonly TagNode[] => {
  const roots: TagBranch[] = [];
  const byName = new Map<string, TagBranch>();

  const branchOf = (name: string, segment: string): TagBranch => {
    const existing = byName.get(name);
    if (existing !== undefined) {
      return existing;
    }
    const branch: TagBranch = { name, segment, own: 0, children: [] };
    byName.set(name, branch);
    return branch;
  };

  for (const summary of summaries) {
    const segments = summary.name.split('/').filter((segment) => segment !== '');
    if (segments.length === 0) {
      continue;
    }

    let parent: TagBranch | null = null;
    for (let index = 0; index < segments.length; index += 1) {
      const branch = branchOf(segments.slice(0, index + 1).join('/'), segments[index] as string);
      if (parent === null) {
        if (!roots.includes(branch)) {
          roots.push(branch);
        }
      } else if (!parent.children.includes(branch)) {
        parent.children.push(branch);
      }
      parent = branch;
    }
    /* Every name has at least one segment, so the loop marked a leaf. */
    if (parent !== null) {
      parent.own = summary.count;
    }
  }

  const totalOf = (branch: TagBranch): number =>
    branch.children.reduce((sum, child) => sum + totalOf(child), branch.own);

  const freeze = (branches: readonly TagBranch[]): readonly TagNode[] =>
    branches
      .map((branch) => ({
        name: branch.name,
        segment: branch.segment,
        own: branch.own,
        total: totalOf(branch),
        children: freeze(branch.children),
      }))
      .sort((left, right) => right.total - left.total || left.name.localeCompare(right.name));

  return freeze(roots);
};
