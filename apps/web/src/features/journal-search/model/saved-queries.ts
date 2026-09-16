/**
 * The list of views a workspace keeps (`F-OE-014` US14.9).
 *
 * A saved query is not a second kind of search: it is a query with a name, and
 * opening one runs exactly the search the box would have run. That is what keeps
 * the rail honest — a view can never show something the query language cannot
 * say, and the query language never grows a feature that only views can reach.
 *
 * The functions here are the list operations, kept pure so the two places that
 * change the list (saving from the search box, removing from the rail) cannot
 * disagree about what "the same view" means.
 */

import type { SavedQuery } from '@/shared/lib/settings/workspace-settings';

/**
 * Adds a view, or replaces the one with the same name.
 *
 * Names are the identity: saving under a name the user already used means "this
 * is what that view is now", which is how a view stays useful after the query
 * underneath it is refined. Matching is case-insensitive so `待整理` and
 * `待整理 ` do not both end up in the rail.
 *
 * @param queries - Current list.
 * @param next - View to add.
 * @returns The new list, in the order the rail will show it.
 */
export const upsertSavedQuery = (
  queries: readonly SavedQuery[],
  next: SavedQuery,
): readonly SavedQuery[] => {
  const wanted = next.name.trim().toLowerCase();
  const kept = queries.filter((query) => query.name.trim().toLowerCase() !== wanted);
  /*
   * Everything the view says travels with it, not only its name and its query:
   * how its answers are read is part of the question (`ADR-0117`), and a save
   * that quietly dropped it would undo the reader's own choice the next time they
   * opened the dialog.
   */
  return [
    ...kept,
    {
      name: next.name.trim(),
      query: next.query.trim(),
      ...(next.sort === undefined ? {} : { sort: next.sort }),
      ...(next.group === undefined ? {} : { group: next.group }),
    },
  ];
};

/**
 * Removes a view by name.
 * @param queries - Current list.
 * @param name - Name to remove.
 * @returns The new list.
 */
export const removeSavedQuery = (
  queries: readonly SavedQuery[],
  name: string,
): readonly SavedQuery[] =>
  queries.filter((query) => query.name.trim().toLowerCase() !== name.trim().toLowerCase());

/**
 * Finds the view a query is saved as, if it is.
 *
 * Used by the search box to say "this is the view you saved" rather than
 * offering to save the same thing twice.
 *
 * @param queries - Current list.
 * @param query - Query text as typed.
 * @returns The matching view, or `null`.
 */
export const findSavedQuery = (
  queries: readonly SavedQuery[],
  query: string,
): SavedQuery | null => {
  const wanted = query.trim();
  return queries.find((entry) => entry.query === wanted) ?? null;
};

/**
 * The address a view opens.
 * @param query - The view's query.
 * @returns A link the rail can render, with the query escaped.
 */
export const savedQueryHref = (query: string): string =>
  `/?q=${encodeURIComponent(query)}`;
