/**
 * What a page says the chat may read (`F-IA-009`, `ADR-0026`).
 *
 * The dock is on every page, and a page knows things the route does not: which
 * results a search found, which entries the user has selected, which list is on
 * screen. Rather than have the chat guess at them — or read the workspace behind
 * the user's back — the page *declares* them, and the dock shows the declaration
 * as chips the user can take away.
 *
 * A declaration is per page and lasts as long as the page is mounted, so walking
 * to another page cannot leave yesterday's material attached.
 */

import { useEffect, useId, useRef } from 'react';
import { useOptionalChatPanel } from '../store/chat-panel-context';
import type { ChatContextItem } from './context';

/**
 * Declares what the current page can be read from.
 *
 * The list has to be stable between renders that change nothing — memoise it in
 * the page — because it is compared by identity to decide whether to re-declare.
 *
 * Declaring is an offer rather than a dependency: a page rendered without a
 * chat above it (a test, a story) simply has nothing to offer to.
 *
 * @param items - What this page offers, in the order it should be shown.
 */
export const useDeclareChatContext = (items: readonly ChatContextItem[]): void => {
  const chat = useOptionalChatPanel();
  const key = useId();
  const declare = chat?.declareContext ?? null;
  /*
   * Held in a ref for the unmount effect: retracting has to happen when the page
   * goes away, and *only* then. Doing it in the declaring effect's cleanup would
   * delete and re-add the declaration on every re-run — and since declaring
   * changes the context, which re-runs the effect, that would be a loop.
   */
  const declareRef = useRef(declare);

  useEffect(() => {
    declareRef.current = declare;
  }, [declare]);

  useEffect(() => {
    if (declare === null) {
      return;
    }
    declare(key, items);
  }, [key, declare, items]);

  useEffect(
    () => () => {
      declareRef.current?.(key, []);
    },
    [key],
  );
};
