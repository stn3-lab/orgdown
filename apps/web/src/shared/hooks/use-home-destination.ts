import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Stable ids for the destinations the fixed Home tab can represent. */
export type HomeDestinationId = 'journal' | 'notes' | 'tasks' | 'insight';

/** A first-level destination the Home control can return to. */
export interface HomeDestination {
  /** Stable destination id. */
  readonly id: HomeDestinationId;
  /** The name shown on the fixed Home tab. */
  readonly label: string;
  /** The address Home returns to. */
  readonly to: string;
}

const HOME_DESTINATION_KEY = 'orgdown.home-destination';
const FALLBACK: HomeDestination = { id: 'journal', label: '随记', to: '/timeline' };

/** The first-level destination exactly at this address, if there is one. */
const firstLevelDestinationAt = (
  pathname: string,
  search = '',
  hash = '',
): HomeDestination | null => {
  if (pathname === '/timeline') {
    return { ...FALLBACK, to: `${pathname}${search}${hash}` };
  }
  if (pathname === '/notes') {
    return { id: 'notes', label: '文稿', to: `${pathname}${search}${hash}` };
  }
  if (pathname === '/tasks') {
    return { id: 'tasks', label: '待办', to: `${pathname}${search}${hash}` };
  }
  if (pathname === '/insight') {
    return { id: 'insight', label: '回看', to: `${pathname}${search}${hash}` };
  }
  return null;
};

/**
 * Reads the first-level destination a path belongs to.
 *
 * A document is part of 文稿, but Home returns to the document list rather than
 * reopening whichever document happened to be last. A query on a first-level
 * page is preserved because it is part of the working view.
 *
 * @param pathname - Current route path.
 * @param search - Current query string.
 * @param hash - Current fragment.
 * @returns The destination, or `null` for settings and utility pages.
 */
const destinationAt = (
  pathname: string,
  search = '',
  hash = '',
): HomeDestination | null =>
  firstLevelDestinationAt(pathname, search, hash) ??
  (pathname.startsWith('/notes/')
    ? { id: 'notes', label: '文稿', to: '/notes' }
    : null);

/** Reads a remembered destination, refusing paths Home does not own. */
const rememberedDestination = (): HomeDestination => {
  try {
    const stored = window.sessionStorage.getItem(HOME_DESTINATION_KEY);
    if (stored === null) {
      return FALLBACK;
    }
    const url = new URL(stored, window.location.origin);
    return destinationAt(url.pathname, url.search, url.hash) ?? FALLBACK;
  } catch {
    return FALLBACK;
  }
};

/**
 * Tracks the most recently used first-level destination.
 *
 * Home and the fixed Home tab share this answer. Visiting a document updates
 * 文稿, not the individual document: the tab remains a stable way back to the
 * function rather than a second, hidden document tab.
 *
 * @returns The current Home destination and the action that goes there.
 */
export const useHomeDestination = (): {
  readonly destination: HomeDestination;
  readonly isCurrent: boolean;
  readonly goHome: () => void;
} => {
  const location = useLocation();
  const navigate = useNavigate();
  const [destination, setDestination] = useState<HomeDestination>(rememberedDestination);

  const current = useMemo(
    () => destinationAt(location.pathname, location.search, location.hash),
    [location.hash, location.pathname, location.search],
  );
  /*
   * `current` maps a document to its parent for the remembered destination, but
   * the fixed Home tab only wears that parent's name while the reader is on the
   * parent itself. An open document keeps the generic Home mark.
   */
  const isCurrent = useMemo(
    () => firstLevelDestinationAt(location.pathname, location.search, location.hash) !== null,
    [location.hash, location.pathname, location.search],
  );

  useEffect(() => {
    if (current === null || current.to === destination.to) {
      return;
    }
    setDestination(current);
    try {
      window.sessionStorage.setItem(HOME_DESTINATION_KEY, current.to);
    } catch {
      // The in-memory destination still works for this window.
    }
  }, [current, destination.to]);

  const goHome = useCallback(() => {
    navigate(destination.to);
  }, [destination.to, navigate]);

  return {
    destination,
    isCurrent,
    goHome,
  };
};
