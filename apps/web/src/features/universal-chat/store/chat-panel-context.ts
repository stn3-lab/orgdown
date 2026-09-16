import { createContext, useContext } from 'react';
import type { ChatContextItem } from '../model/context';

/**
 * The docked chat, as anything that can open it sees it (`F-IA-009`,
 * `ADR-0026`).
 *
 * There is one panel for the whole application, so the rail's row, the command
 * palette and the keyboard chord all speak to the same thing — and a page that
 * is not the one that opened it does not close it.
 */
export interface ChatPanelState {
  /** Whether the workspace offers the dock at all (`chatPlacement`). */
  readonly isAvailable: boolean;
  /** Whether it is on screen right now. */
  readonly isOpen: boolean;
  /** Opens it. */
  readonly open: () => void;
  /** Closes it, leaving the conversation where it is. */
  readonly close: () => void;
  /** Opens it when it is closed, closes it when it is open. */
  readonly toggle: () => void;
  /** What the pages have offered to be read, in declaration order. */
  readonly declared: readonly ChatContextItem[];
  /**
   * Replaces one page's declaration.
   *
   * @param key - Stable key for the page doing the declaring.
   * @param items - What it offers; empty retracts it.
   */
  readonly declareContext: (key: string, items: readonly ChatContextItem[]) => void;
}

export const ChatPanelContext = createContext<ChatPanelState | null>(null);

/**
 * Reaches the docked chat.
 * @returns Its state and the ways to change it.
 * @throws {Error} When used outside a `ChatPanelProvider`.
 */
export const useChatPanel = (): ChatPanelState => {
  const state = useContext(ChatPanelContext);
  if (state === null) {
    throw new Error('useChatPanel must be used inside a ChatPanelProvider.');
  }
  return state;
};

/**
 * Reaches the dock if there is one.
 *
 * For the surfaces that *offer* something to it — a page declaring what it can
 * be read from — where a page without a chat is a valid composition (a test, a
 * story, the capture window). The chat's own surfaces use {@link useChatPanel}
 * and expect it, because a panel with no state is a bug rather than a choice.
 *
 * @returns The state, or `null` when no provider is above.
 */
export const useOptionalChatPanel = (): ChatPanelState | null => useContext(ChatPanelContext);
