import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { ChatPanelContext, type ChatPanelState } from './chat-panel-context';
import type { ChatContextItem } from '../model/context';

/**
 * Whether two declarations say the same thing.
 *
 * Compared by content rather than by identity: a page rebuilds its list from
 * whatever it is rendering, and a search that returns fresh arrays every render
 * would otherwise declare "the same thing" forever — each time looking new, each
 * time re-rendering the panel. What matters is what would be *sent*, so that is
 * what is compared.
 *
 * @param left - Declaration already held.
 * @param right - Declaration being offered.
 * @returns `true` when nothing would change.
 */
const sameDeclaration = (
  left: readonly ChatContextItem[],
  right: readonly ChatContextItem[],
): boolean => {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((item, index) => {
    const other = right[index] as ChatContextItem;
    if (item.id !== other.id || item.label !== other.label || item.size !== other.size) {
      return false;
    }
    if (item.sources.length !== other.sources.length) {
      return false;
    }
    return item.sources.every((source, sourceIndex) => {
      const target = other.sources[sourceIndex];
      return (
        target !== undefined &&
        source.reference === target.reference &&
        source.label === target.label &&
        source.day === target.day &&
        source.text === target.text
      );
    });
  });
};

/**
 * Owns whether the chat is on screen (`F-IA-009`, `ADR-0026`).
 *
 * Above the routes, because the rail, the keyboard chord and the panel are three
 * doors into one room: opening it from the rail must not close it when the user
 * walks to another page, which is what a per-page state would do.
 *
 * The conversation itself is not here — it lives in the panel, so closing the
 * panel does not throw away what the user was in the middle of (the dock's
 * transcripts are session state until named threads exist).
 *
 * @param props - The subtree whose pages can open the chat.
 * @returns The provider element.
 */
export const ChatPanelProvider = ({ children }: { readonly children: ReactNode }) => {
  const { settings } = useWorkspace();
  const [isOpen, setIsOpen] = useState(false);
  /** What each page has offered, by the key it declared under. */
  const [declared, setDeclared] = useState<ReadonlyMap<string, readonly ChatContextItem[]>>(
    new Map(),
  );
  const isAvailable = (settings.chatPlacement ?? 'dock') !== 'off';

  /*
   * Declaring is deliberately not part of the memo below: it is called from
   * effects, and an identity that changed with the state would re-declare on
   * every render.
   */
  const declareContext = useCallback((key: string, items: readonly ChatContextItem[]) => {
    setDeclared((current) => {
      /*
       * A declaration that says the same thing must not change the state: the
       * pages declare from an effect, and a new `Map` every time would make the
       * context value new, re-run that effect, and spin.
       */
      if (sameDeclaration(current.get(key) ?? [], items)) {
        return current;
      }

      const next = new Map(current);
      if (items.length === 0) {
        next.delete(key);
      } else {
        next.set(key, items);
      }
      return next;
    });
  }, []);

  const value = useMemo<ChatPanelState>(
    () => ({
      isAvailable,
      isOpen: isAvailable && isOpen,
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
      toggle: () => setIsOpen((open) => !open),
      declared: [...declared.values()].flat(),
      declareContext,
    }),
    [isAvailable, isOpen, declared, declareContext],
  );

  return <ChatPanelContext.Provider value={value}>{children}</ChatPanelContext.Provider>;
};
