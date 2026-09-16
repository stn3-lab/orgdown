import { useCallback, useMemo, useState, type RefObject } from 'react';
import { queryTokenAt, suggestQuery, type QuerySuggestion } from '@orgdown/orgdown-index';

/** What the search box offers while the user is typing (`F-IA-003` AC5). */
export interface QuerySuggestions {
  /** Rows to offer, best first. Empty when there is nothing to say. */
  readonly rows: readonly QuerySuggestion[];
  /** Which row Enter would take. */
  readonly activeIndex: number;
  /** Tracks the caret; the token under it is what suggestions are for. */
  readonly onCaret: (caret: number) => void;
  /** Tracks the pointer so hover and keyboard agree on the row. */
  readonly hover: (index: number) => void;
  /** Writes a suggestion into the query. */
  readonly accept: (index: number) => void;
  /** Forgets the menu without touching the text. */
  readonly dismiss: () => void;
  /**
   * Offers a key to the menu.
   *
   * The same contract the link picker uses in the editor: the menu answers
   * `true` for the keys it took, and everything else is left to the box.
   *
   * @param key - The key that was pressed.
   * @returns `true` when the menu handled it.
   */
  readonly onKey: (key: string) => boolean;
}

/**
 * Suggests what could come next in a query.
 *
 * The query language is the feature (`F-OE-014`) and the placeholder is a thin
 * place to learn it from: this turns the field tables and the workspace's own
 * tag vocabulary into something the user can read while typing, without a
 * second definition of either.
 *
 * @param props - The query, where the caret is, and the workspace's vocabulary.
 * @returns The rows, the highlight, and the keys the menu owns.
 */
export const useQuerySuggestions = ({
  query,
  setQuery,
  inputRef,
  tags,
  today,
}: {
  readonly query: string;
  readonly setQuery: (query: string) => void;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  /** The tag vocabulary, most used first. */
  readonly tags: readonly string[];
  /** Local day, so the date fields can offer it. */
  readonly today: string;
}): QuerySuggestions => {
  const [caret, setCaret] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDismissed, setIsDismissed] = useState(false);

  const rows = useMemo(
    () => (isDismissed ? [] : suggestQuery(query, caret, { tags, today })),
    [isDismissed, query, caret, tags, today],
  );

  const onCaret = useCallback((next: number) => {
    setCaret(next);
    // Moving the caret is the user asking again: what was dismissed is no
    // longer the question they are asking.
    setIsDismissed(false);
  }, []);

  const accept = useCallback(
    (index: number) => {
      const row = rows[index];
      if (row === undefined) {
        return;
      }
      const token = queryTokenAt(query, caret);
      const next = `${query.slice(0, token.from)}${row.insert}${query.slice(token.to)}`;
      setQuery(next);
      /*
       * The caret goes after what was written, and it is set on the element
       * rather than left to React: the box is uncontrolled while typing, and a
       * caret that ended up in the wrong place would make the next suggestion
       * be about a different token.
       */
      const at = token.from + row.insert.length;
      setCaret(at);
      window.requestAnimationFrame(() => {
        inputRef.current?.setSelectionRange(at, at);
      });
    },
    [rows, query, caret, setQuery, inputRef],
  );

  const onKey = useCallback(
    (key: string): boolean => {
      if (rows.length === 0) {
        return false;
      }
      switch (key) {
        case 'ArrowDown':
          setActiveIndex((current) => (current + 1) % rows.length);
          return true;
        case 'ArrowUp':
          setActiveIndex((current) => (current - 1 + rows.length) % rows.length);
          return true;
        case 'Tab':
          accept(activeIndex);
          return true;
        case 'Enter':
          /*
           * Enter belongs to the menu while it is open, exactly as it does in
           * the editor's link picker: picking a row is what someone pressing it
           * means when a list is in front of them.
           */
          accept(activeIndex);
          return true;
        case 'Escape':
          setIsDismissed(true);
          return true;
        default:
          return false;
      }
    },
    [rows, activeIndex, accept],
  );

  return {
    rows,
    activeIndex: rows.length === 0 ? -1 : Math.min(activeIndex, rows.length - 1),
    onCaret,
    hover: setActiveIndex,
    accept,
    dismiss: () => setIsDismissed(true),
    onKey,
  };
};
