import {
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCommand } from '@/features/commands';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import DocumentTabs from '@/features/open-documents/components/DocumentTabs';
import { useTabLanding } from '@/features/open-documents';
import { useWindowHistory } from '@/shared/hooks/use-window-history';
import { describeKeys } from '@/shared/lib/text/key-glyphs';

const SEARCH_SHORTCUT = describeKeys('Mod+K');

interface AppChromeProps {
  /** Whether the desktop rail is folded away. */
  readonly isSidebarCollapsed?: boolean;
  /** Folds or unfolds the desktop rail. */
  readonly onToggleSidebar?: () => void;
}

/**
 * The window's own strip, above the rail and the work card.
 *
 * The prototype gives the window a 46px chrome row that belongs to the stage,
 * not to the page (`ADR-0268`). One row holds the sidebar fold, the application
 * history, the open documents and the window tools. The work card starts
 * directly below it, so the paper no longer pays for a second tab row
 * (`ADR-0319`).
 *
 * The application mark belongs to the rail. Open documents therefore begin at
 * the work card's leading edge instead of behind a second, memory-based Home
 * tab. Folding removes the rail's width but never reorders the row. On macOS
 * the native traffic-light reserve is part of the leading padding, so the
 * controls never touch the window buttons.
 *
 * The row is also the window's drag region. On macOS the native traffic lights
 * sit inside it, and the stylesheet reserves their width only in that host.
 *
 * @returns The window chrome.
 */
const AppChrome = ({
  isSidebarCollapsed = false,
  onToggleSidebar,
}: AppChromeProps) => {
  const navigate = useNavigate();
  const chat = useChatPanel();
  const history = useWindowHistory();
  const land = useTabLanding();

  useCommand({
    id: 'app.search',
    title: '搜索工作区',
    keywords: ['search', 'find', '搜索'],
    shortcut: 'Mod+K',
    run: () => navigate('/timeline?search=1'),
  });

  return (
    <header
      data-app-chrome
      data-window-drag
      className="relative z-20 flex h-[var(--app-toolbar-height)] shrink-0 items-center overflow-hidden px-3 text-caption text-text-secondary"
    >
      {/*
        History belongs to the window, not to a page (`ADR-0292`). The journal
        used to be the only screen with back and forward, which said that
        travelling between places was something one page could do; every screen
        stands in the same history, so the two controls stand here.
      */}
      <div
        data-chrome-sidebar-zone
        data-chrome-left-zone
        className={`flex shrink-0 items-center justify-end gap-1 ${
          isSidebarCollapsed
            ? 'ml-1'
            : 'lg:ml-0 lg:w-[calc(var(--app-rail-width)-var(--app-chrome-traffic-reserve))]'
        }`}
      >
        <div data-chrome-left-controls className="flex shrink-0 items-center gap-[2px]">
          <button
            type="button"
            aria-label={isSidebarCollapsed ? '展开侧栏' : '收起侧栏'}
            title={isSidebarCollapsed ? '展开侧栏' : '收起侧栏'}
            aria-pressed={isSidebarCollapsed}
            onClick={() => onToggleSidebar?.()}
            className="hidden size-6 place-items-center rounded-[7px] transition-colors hover:bg-bg-ui hover:text-text-primary lg:grid"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen size={16} strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={16} strokeWidth={1.6} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            aria-label="后退"
            title="后退 · Alt+←"
            onClick={() => navigate(-1)}
            disabled={!history.canGoBack}
            className="grid size-6 place-items-center rounded-[7px] transition-colors hover:bg-bg-ui hover:text-text-primary disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-text-secondary"
          >
            <ChevronLeft size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="前进"
            title="前进 · Alt+→"
            onClick={() => navigate(1)}
            disabled={!history.canGoForward}
            className="grid size-6 place-items-center rounded-[7px] transition-colors hover:bg-bg-ui hover:text-text-primary disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-text-secondary"
          >
            <ChevronRight size={16} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/*
        The card begins after the rail's `mr-2.5`; matching that gap here puts
        the first document tab on the card's left axis at every rail width.
      */}
      <div
        data-chrome-document-tabs
        className={`min-w-0 flex-1 ${isSidebarCollapsed ? 'ml-1' : 'ml-1 lg:ml-2.5'}`}
      >
        <DocumentTabs onClosed={land} />
      </div>

      <div className="ml-2 flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label="搜索"
          title={`搜索… · ${SEARCH_SHORTCUT}`}
          onClick={() => navigate('/timeline?search=1')}
          className="flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-caption text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <Search size={14} strokeWidth={1.6} aria-hidden="true" />
          <span className="hidden xl:inline">搜索</span>
          <kbd className="hidden select-none text-caption text-text-disabled xl:inline">
            {SEARCH_SHORTCUT}
          </kbd>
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
      </div>
    </header>
  );
};

export default AppChrome;
