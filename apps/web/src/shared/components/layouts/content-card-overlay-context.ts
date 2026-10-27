import { createContext, useContext } from 'react';

/**
 * The mounted overlay layer of the current content card.
 *
 * `undefined` means the page is rendered without the app shell, which keeps
 * page-level tests and isolated stories useful. `null` means the shell exists
 * but its overlay has not mounted yet.
 */
export const ContentCardOverlayContext = createContext<HTMLDivElement | null | undefined>(
  undefined,
);

/**
 * Finds the stationary overlay layer of the app's content card.
 *
 * @returns The overlay target, or `undefined` outside the app shell.
 */
export const useContentCardOverlay = (): HTMLDivElement | null | undefined =>
  useContext(ContentCardOverlayContext);
