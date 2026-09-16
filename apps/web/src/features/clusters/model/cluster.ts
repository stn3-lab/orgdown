/**
 * What a cluster is, and what makes a document belong to one (`F-OE-013`).
 *
 * A cluster is a **name the workspace already uses**, not a new kind of record.
 * Two facts in the text decide that, and both were measured rather than chosen:
 *
 * * a note is **flat** — `parseNotePath` refuses a path with a slash in it
 *   (`packages/orgdown-core/src/notes/paths.ts`), so "the folder this note is
 *   in" is not a thing a note can have;
 * * the two mechanisms that already name a group of documents are the **tag
 *   namespace** (`#项目A`, `#工作/项目A`) and the **link graph** (a note that
 *   others point at with `[[项目A]]`).
 *
 * So membership is derived from what the files say, every time it is asked
 * (`ADR-0002`): nothing is stored, nothing is converted, and a document that
 * gains a tag or a link joins the cluster by that act alone — the "imperceptible
 * upgrade" `F-OE-013` US-OE-013.3 asks for.
 */

/** How one document belongs to a cluster. */
import { clusterNoteName } from '@orgdown/orgdown-index';

export { clusterNoteName };

export type ClusterMembership =
  /** It carries the tag, or one written under it. */
  | 'tag'
  /** It points at the note with that name. */
  | 'link'
  /** Both, which is the strongest thing a file can say about belonging. */
  | 'both';

/** One document, and why it is here. */
export interface ClusterMember<T> {
  readonly member: T;
  readonly via: ClusterMembership;
}

/**
 * Reads the cluster a page was asked for.
 *
 * The key is a name, written the way the user writes it: `项目A` or
 * `工作/项目A`. A leading `#` is tolerated because that is how the name is
 * spelled in a note, and a name that is empty or only punctuation is not a
 * cluster — it is a typo, and answering it with an empty page would hide that.
 *
 * @param raw - The `key` parameter as it arrived.
 * @returns The name, or `null` when there is nothing to look for.
 */
export const parseClusterKey = (raw: string | null | undefined): string | null => {
  if (raw === null || raw === undefined) {
    return null;
  }
  const name = raw.trim().replace(/^#+/u, '').replace(/\/+$/u, '').trim();
  return name === '' ? null : name;
};

/** Where a cluster's page lives. */
export const clusterHref = (name: string): string => `/clusters?key=${encodeURIComponent(name)}`;

/**
 * The two questions that find a cluster's members.
 *
 * Both are already in the query language (`F-OE-014`), which is the point: the
 * page adds a place, not a mechanism. `tag:` matches a namespace and everything
 * written under it; `link:` matches what points at the note with that name.
 *
 * The link half asks about the **last segment** — `项目A` for `工作/项目A` — for
 * the reason `clusterNoteName` documents: a note's name cannot contain a slash,
 * so the note a cluster points at is the one named `项目A`. The rule itself is
 * the index's (`clusterBelonging`), which is also what the `cluster:` filter
 * evaluates; this file only spells the two halves as queries.
 *
 * @param name - The cluster's name.
 * @returns One query per membership mechanism.
 */


export const clusterQueries = (
  name: string,
): { readonly byTag: string; readonly byLink: string } => ({
  byTag: `tag:${name}`,
  byLink: `link:${clusterNoteName(name)}`,
});

/**
 * Merges the two halves of a membership list.
 *
 * A document that both carries the tag and points at the note is one row, not
 * two: it is the same file saying two things, and listing it twice would make
 * the page look bigger than the cluster is. The order is the tagged half's,
 * then whatever only the link half found — a stable order that does not depend
 * on which query answered first.
 *
 * @param tagged - Members found by the tag query.
 * @param linked - Members found by the link query.
 * @param idOf - How to recognise the same document in both lists.
 * @returns Members, each once, with how it belongs.
 */
export const mergeMembers = <T>(
  tagged: readonly T[],
  linked: readonly T[],
  idOf: (item: T) => string,
): readonly ClusterMember<T>[] => {
  const linkedIds = new Set(linked.map(idOf));
  const members: ClusterMember<T>[] = tagged.map((member) => ({
    member,
    via: linkedIds.has(idOf(member)) ? 'both' : 'tag',
  }));
  const seen = new Set(tagged.map(idOf));
  for (const member of linked) {
    if (!seen.has(idOf(member))) {
      members.push({ member, via: 'link' });
    }
  }
  return members;
};

/** The words the page uses for how a document belongs. */
export const membershipLabel = (via: ClusterMembership): string =>
  via === 'tag' ? '带这个标签' : via === 'link' ? '指到这篇笔记' : '标签 + 链接';

/**
 * The saved views that are about this cluster (`F-OE-014` US14.9).
 *
 * A view is a query with a name, so "this cluster's views" is not a new kind of
 * record either: it is the views whose query mentions the name. That is also
 * how US-OE-013.6 (a cluster remembers how it is read) gets its first half — the
 * views exist, and the page collects them.
 *
 * @param views - The workspace's saved queries.
 * @param name - The cluster's name.
 * @returns The views that mention it.
 */
export const clusterViews = <T extends { readonly query: string }>(
  views: readonly T[],
  name: string,
): readonly T[] => views.filter((view) => view.query.includes(name));
