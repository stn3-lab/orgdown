import { useLayoutEffect, useState } from 'react';
import {
  NavigationType,
  useLocation,
  useNavigationType,
} from 'react-router-dom';

/** Which directions the current window history can travel. */
export interface WindowHistoryState {
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
}

/** Browser history state written by React Router's browser history. */
interface IndexedHistoryState {
  readonly idx?: unknown;
}

const MAX_INDEX_KEY = 'orgdown.history.max-index';

/**
 * Reads the history index React Router stores on the browser entry.
 *
 * The router does not expose `canGoBack` or `canGoForward`, but its browser
 * history writes the current entry's index into `history.state.idx`.
 *
 * @returns The current entry's index, or zero when no index is available.
 */
const currentHistoryIndex = (): number => {
  const state = window.history.state as IndexedHistoryState | null;
  return typeof state?.idx === 'number' && Number.isInteger(state.idx)
    ? Math.max(0, state.idx)
    : 0;
};

/** Reads the furthest index this tab has seen, when the browser keeps it. */
const rememberedMaximum = (): number => {
  try {
    const stored = Number.parseInt(window.sessionStorage.getItem(MAX_INDEX_KEY) ?? '', 10);
    return Number.isInteger(stored) && stored >= 0 ? stored : 0;
  } catch {
    return 0;
  }
};

/** Remembers the furthest index without letting storage failures break the shell. */
const rememberMaximum = (index: number): void => {
  try {
    window.sessionStorage.setItem(MAX_INDEX_KEY, String(index));
  } catch {
    // The controls still work for this render; persistence is an enhancement.
  }
};

/**
 * Reports whether the window can travel back or forward.
 *
 * React Router's browser history does not publish the length of the forward
 * stack. The hook therefore tracks the largest index seen in this tab: a
 * `POP` keeps that maximum, a `PUSH` starts a new branch and resets it, and a
 * `REPLACE` leaves the entries on either side untouched.
 *
 * @returns The two available history directions.
 */
export const useWindowHistory = (): WindowHistoryState => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const initialIndex = currentHistoryIndex();
  const [maximum, setMaximum] = useState(
    Math.max(initialIndex, rememberedMaximum()),
  );
  const index = currentHistoryIndex();

  useLayoutEffect(() => {
    const nextIndex = currentHistoryIndex();
    if (navigationType === NavigationType.Push) {
      setMaximum(nextIndex);
      rememberMaximum(nextIndex);
    } else if (nextIndex > maximum) {
      setMaximum(nextIndex);
      rememberMaximum(nextIndex);
    }
  }, [location.key, maximum, navigationType]);

  return {
    canGoBack: index > 0,
    // A push starts a new branch immediately; waiting for the layout effect
    // would leave Forward enabled for one painted frame.
    canGoForward: navigationType !== NavigationType.Push && index < maximum,
  };
};
