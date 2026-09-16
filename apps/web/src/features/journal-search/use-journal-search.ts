import { useEffect, useRef, useState, type RefObject } from 'react';
import { useRequest } from 'ahooks';
import type { DocumentMatch } from '@orgdown/orgdown-index';
import type {
  JournalEntryRef,
  JournalRepository,
} from '@/entities/journal-entry/api/journal-repository';

/** Search state and the affordances that drive it. */
export interface JournalSearch {
  /** Whether the search surface is showing instead of the journal. */
  readonly isOpen: boolean;
  /** Current query text. */
  readonly query: string;
  /** Matching entries, newest bucket first. */
  readonly results: readonly JournalEntryRef[];
  /**
   * Matching notes (`F-IA-003`).
   *
   * A note has no day and no bucket, so it cannot be rendered as an entry; the
   * two kinds of result are kept apart here and brought together in the view,
   * which is the only place that knows how to show each one.
   */
  readonly noteResults: readonly DocumentMatch[];
  /** Failure from the last search, when there was one. */
  readonly error: Error | undefined;
  /** Attach to the query input so opening search can focus it. */
  readonly inputRef: RefObject<HTMLInputElement | null>;
  /** Replaces the query. */
  readonly setQuery: (query: string) => void;
  /** Opens search. */
  readonly open: () => void;
  /** Closes search and clears the query. */
  readonly close: () => void;
  /** Re-runs the current query. */
  readonly refresh: () => void;
}

/**
 * Owns journal search: the query, the results, the shortcut and the focus.
 *
 * `F-IA-003` is the requirement; the scan behind it is a linear sweep until the
 * rebuildable index in `packages/orgdown-index` exists, which ADR-0002 permits
 * because the results are derived, never stored.
 *
 * @param repository - Journal repository to search.
 * @param isReady - Whether the workspace carrier has settled.
 * @returns The search state and its affordances.
 */
export const useJournalSearch = (
  repository: JournalRepository,
  isReady: boolean,
): JournalSearch => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const request = useRequest(
    async () => {
      if (!isReady || !isOpen) {
        return { entries: [], notes: [] };
      }
      const trimmed = query.trim();
      if (trimmed === '') {
        return { entries: [], notes: [] };
      }

      /*
       * One call either way: plain words take the two scans, and a query with a
       * filter (`F-OE-014`) takes the query engine over the same snapshot.
       */
      return repository.queryWorkspace(trimmed);
    },
    { refreshDeps: [repository, query, isReady, isOpen], debounceWait: 150 },
  );

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen]);

  return {
    isOpen,
    query,
    results: request.data?.entries ?? [],
    noteResults: request.data?.notes ?? [],
    error: request.error,
    inputRef,
    setQuery,
    open: () => setIsOpen(true),
    close: () => {
      setIsOpen(false);
      setQuery('');
    },
    refresh: () => {
      void request.refresh();
    },
  };
};
