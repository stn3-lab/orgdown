import { createContext, useContext } from 'react';
import type { OpenDocuments, TabDrop } from '../model/open-documents';

/** What a page may do with the window's open notes (`F-OE-005` US1). */
export interface OpenDocumentsHost extends OpenDocuments {
  /**
   * The notes this workspace pins, in pin order (`US-OE-005.8`).
   *
   * Held here rather than in the page because two surfaces draw it — the head of
   * the tab strip and the 「固定」 group in the notes list — and two readers of
   * one list are two chances to disagree about it.
   */
  readonly pinned: readonly string[];
  /**
   * The notes whose tabs were closed, most recent first (`AC-OE-005.5`).
   *
   * The switcher offers them first when nothing is typed, and one chord gives
   * back the most recent — the answer VS Code calls "Reopen closed editor" (R72).
   */
  readonly recentlyClosed: readonly string[];
  /** Records that a note is open — from a tab, a link, the switcher, an address. */
  readonly remember: (slug: string) => void;
  /**
   * Closes a tab and answers where the reader should land.
   *
   * `null` means "nowhere": the caller decides what an empty strip means, which
   * is a question about the application's places rather than about its tabs.
   *
   * @param slug - The note to close.
   * @returns The slug that came forward, or `null` when nothing is open.
   */
  readonly close: (slug: string) => string | null;
  /** Pins a note to the workspace, or unpins it when it is already pinned. */
  readonly togglePin: (slug: string) => void;
  /**
   * Puts a tab where it was dropped (`AC-OE-005.1`).
   *
   * The group it lands in decides whether it is pinned, so one gesture covers
   * both "put this here" and "keep this here" — see `moveTab`.
   */
  readonly move: (slug: string, drop: TabDrop) => void;
  /**
   * Closes every tab but the one in front, and answers where the reader lands.
   *
   * `null` means "nowhere", the same answer {@link close} gives: a pinned note
   * survives this, so a window with favourites never ends up empty.
   */
  readonly closeOthers: () => string | null;
  /** Closes every unpinned tab, and answers where the reader lands. */
  readonly closeAll: () => string | null;
  /**
   * Reopens the note that was closed last.
   *
   * @returns The note that came back, or `null` when nothing was closed.
   */
  readonly reopenClosed: () => string | null;
  /**
   * Follows a note that was renamed: its tab and its pin move with it.
   *
   * @param from - The note's old slug.
   * @param to - The note's new slug.
   */
  readonly rename: (from: string, to: string) => void;
  /** Forgets a note that is gone: its tab closes and its pin goes. */
  readonly forget: (slug: string) => void;
}

export const OpenDocumentsContext = createContext<OpenDocumentsHost | null>(null);

/**
 * The window's open notes.
 * @returns The host, or `null` outside the provider.
 */
export const useOpenDocuments = (): OpenDocumentsHost | null => useContext(OpenDocumentsContext);
