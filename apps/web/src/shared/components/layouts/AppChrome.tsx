import { ChevronLeft, ChevronRight, MessageCircle, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AppearanceToggle from '@/widgets/appearance-toggle/AppearanceToggle';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import { useCommandHost } from '@/features/commands';

/**
 * The window's own strip, above the rail and the work card.
 *
 * The prototype gives the window a 46px chrome row that belongs to the plane,
 * not to the page (`ADR-0268`): the plane is one surface, and the page keeps its
 * own head inside the card. Only what belongs to the window lives here — the
 * command palette, capture, the chat and appearance. A page's own actions stay
 * where they are.
 *
 * The open documents do **not** stand here (`ADR-0270`): a tab is part of the
 * paper it opens, so the strip is the card's own top edge rather than a row on
 * the plane. The chrome keeps its left side as the window's drag handle, and
 * the two history controls sit at its start: back and forward are properties of
 * the window's address, not of a page (`ADR-0292`).
 *
 * The row is also the window's drag region. On macOS the native traffic lights
 * sit inside it, and the stylesheet reserves their width only in that host.
 *
 * @returns The window chrome.
 */
const AppChrome = () => {
  const navigate = useNavigate();
  const chat = useChatPanel();
  const { openPalette } = useCommandHost();

  return (
    <header
      data-app-chrome
      data-window-drag
      className="relative z-20 flex h-[var(--app-toolbar-height)] shrink-0 items-center gap-3 px-3 text-text-secondary"
    >
      {/*
        History belongs to the window, not to a page (`ADR-0292`). The journal
        used to be the only screen with back and forward, which said that
        travelling between places was something one page could do; every screen
        stands in the same history, so the two controls stand here.
      */}
      <div className="flex shrink-0 items-center gap-[2px]">
        <button
          type="button"
          aria-label="后退"
          title="后退 · Alt+←"
          onClick={() => navigate(-1)}
          className="grid size-7 place-items-center rounded-[8px] transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <ChevronLeft size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="前进"
          title="前进 · Alt+→"
          onClick={() => navigate(1)}
          className="grid size-7 place-items-center rounded-[8px] transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <ChevronRight size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label="命令面板"
          title="命令面板 · ⌘⇧P"
          onClick={openPalette}
          className="grid size-7 place-items-center rounded-[8px] transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <Search size={16} strokeWidth={1.6} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => navigate('/timeline?compose=1')}
          title="记下此刻 · ⌘N"
          className="flex h-7 items-center rounded-[8px] px-2 text-label transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          记
        </button>
        {chat.isAvailable && (
          <button
            type="button"
            aria-label="对话"
            aria-pressed={chat.isOpen}
            title="对话 · ⌘I"
            onClick={() => chat.toggle()}
            className={`grid size-7 place-items-center rounded-[8px] transition-colors hover:bg-bg-ui hover:text-text-primary ${
              chat.isOpen ? 'bg-bg-active-pill text-text-primary' : ''
            }`}
          >
            <MessageCircle size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        )}
        <AppearanceToggle variant="icon" />
      </div>
    </header>
  );
};

export default AppChrome;
