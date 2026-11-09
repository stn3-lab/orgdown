import React, { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useWorkspace } from '@/app/providers/workspace-context';
import AppSidebar from '@/widgets/app-sidebar/AppSidebar';
import ChatPanel from '@/features/universal-chat/components/ChatPanel';
import LinkPreviewLayer from '@/features/link-preview/components/LinkPreviewLayer';
import ExternalChangeNotice from '@/features/external-change/components/ExternalChangeNotice';
import EditorCommands from '@/features/org-editor/ui/EditorCommands';
import PluginCommands from '@/features/plugins/components/PluginCommands';
import PluginRunNotice from '@/features/plugins/components/PluginRunNotice';
import PluginScheduler from '@/features/plugins/components/PluginScheduler';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import NoteOutlineProvider from '@/features/note-outline/model/NoteOutlineProvider';
import AppChrome from './AppChrome';
import CompactBar from './CompactBar';
import ContentCardViewport from './ContentCardViewport';

/**
 * Props for the Layout component.
 */
interface LayoutProps {
  /** The content to be rendered within the layout. */
  children: React.ReactNode;
  /** Whether the route is content on paper or navigation on the window stage. */
  readonly contentSurface?: 'card' | 'stage';
  /**
   * A window-level status line for the rail's foot.
   *
   * The demo dataset's name is a fact about the session rather than about the
   * page (`docs/guides/dev-datasets.md`), so it lives where the session's other
   * facts do. Handed in as a node because the shell must not know what a
   * dataset is.
   */
  footerNotice?: React.ReactNode;
}

/**
 * Main layout component for the application.
 * @param {LayoutProps} props - The props for the component.
 * @returns {React.ReactElement} The rendered layout structure.
 */
const Layout: React.FC<LayoutProps> = ({
  children,
  contentSurface = 'card',
  footerNotice,
}) => {
  const chat = useChatPanel();
  /*
   * Whether the workspace is open is a fact about the window, not about a page:
   * a control that writes settings or reads files means nothing until the
   * carrier has resolved. The shell states it so that a screen can be waited
   * for rather than slept through (`scripts/lib/browser.mjs`, the probes).
   */
  const { status } = useWorkspace();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [railWidth, setRailWidth] = useState(176);
  const [chatWidth, setChatWidth] = useState(360);
  const railDrag = useRef<{ readonly startX: number; readonly startWidth: number } | null>(
    null,
  );
  const chatDrag = useRef<{ readonly startX: number; readonly startWidth: number } | null>(
    null,
  );
  const shellStyle = {
    '--app-rail-width': `${String(railWidth)}px`,
    '--app-chat-width': `${String(chatWidth)}px`,
  } as CSSProperties;

  const resizeRail = (width: number): void => {
    setRailWidth(Math.min(320, Math.max(160, Math.round(width))));
  };

  const startRailResize = (event: PointerEvent<HTMLButtonElement>): void => {
    railDrag.current = { startX: event.clientX, startWidth: railWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveRailResize = (event: PointerEvent<HTMLButtonElement>): void => {
    if (railDrag.current === null) {
      return;
    }
    resizeRail(railDrag.current.startWidth + event.clientX - railDrag.current.startX);
  };

  const finishRailResize = (event: PointerEvent<HTMLButtonElement>): void => {
    railDrag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const resizeChat = (width: number): void => {
    setChatWidth(Math.min(560, Math.max(280, Math.round(width))));
  };

  const startChatResize = (event: PointerEvent<HTMLButtonElement>): void => {
    chatDrag.current = { startX: event.clientX, startWidth: chatWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveChatResize = (event: PointerEvent<HTMLButtonElement>): void => {
    if (chatDrag.current === null) {
      return;
    }
    /*
     * The chat handle is on the dock's left edge. Dragging that edge left must
     * make the dock wider, so its pointer delta is subtracted rather than added.
     */
    resizeChat(chatDrag.current.startWidth - (event.clientX - chatDrag.current.startX));
  };

  const finishChatResize = (event: PointerEvent<HTMLButtonElement>): void => {
    chatDrag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    /*
     * One translucent stage, one card (`ADR-0268`, `ADR-0317`): the window's
     * chrome stands on the stage above both the rail and the work card, the rail
     * paints nothing, and the card rests above the stage. The host owns the
     * window, so the application draws no second window edge.
     *
     * The rail and content do not draw two background columns. The seam that
     * used to divide them was the reason the window read as a dashboard bolted
     * to a sidebar; now only the content card has an edge, and that edge is the
     * card's own.
     *
     * Exactly one column owns the scrollbar — the content (`docs/design-system.md`
     * §2). The rail keeps the height the window gave it, so its foot, where
     * settings live, is on screen at every scroll position however long the
     * timeline behind it is.
     *
     * The chat is a dock when it is open (`F-IA-009`): it belongs to the window
     * rather than to a page, so it survives navigation and the page it is
     * standing beside keeps its own width. It shares the stage with the rail and
     * paints neither a card nor a divider; the work card stays the only raised
     * surface.
     */
    <NoteOutlineProvider>
      <div
        data-workspace-status={status}
        data-rail-width={railWidth}
        data-chat-width={chatWidth}
        className="app-canvas flex h-screen flex-col overflow-hidden text-text-primary"
        style={shellStyle}
      >
        <AppChrome
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
        />
        <div
          data-app-shell-row
          data-sidebar-state={isSidebarCollapsed ? 'collapsed' : 'expanded'}
          className="flex min-h-0 min-w-0 flex-1 pb-3 pl-3 pr-3"
        >
          <div
            data-sidebar-slot
            aria-hidden={isSidebarCollapsed}
            inert={isSidebarCollapsed ? true : undefined}
            className={`relative hidden shrink-0 transition-[width,opacity,margin] duration-200 ease-[cubic-bezier(0.2,0.7,0.2,1)] motion-reduce:transition-none lg:block ${
              isSidebarCollapsed
                ? 'pointer-events-none w-0 overflow-hidden opacity-0'
                : 'mr-2.5 w-[var(--app-rail-width)] overflow-visible opacity-100'
            }`}
          >
            <AppSidebar footerNotice={footerNotice} />
            {!isSidebarCollapsed && (
              <button
                type="button"
                aria-label={`调整侧栏宽度，当前 ${String(railWidth)} 像素`}
                title="拖动调整侧栏宽度，双击恢复"
                onPointerDown={startRailResize}
                onPointerMove={moveRailResize}
                onPointerUp={finishRailResize}
                onPointerCancel={finishRailResize}
                onDoubleClick={() => resizeRail(176)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    resizeRail(railWidth - 8);
                  }
                  if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    resizeRail(railWidth + 8);
                  }
                }}
                data-resize-edge="rail"
                className="absolute inset-y-2 right-[-10px] z-20 hidden w-2 cursor-col-resize touch-none rounded-full hover:bg-border-subtle/70 focus-visible:bg-border-subtle/70 focus-visible:outline-none lg:block"
              />
            )}
          </div>
          {/*
            `min-h-full` on a page means "at least the card", which is a definite
            height here because this column is one.
          */}
          <div data-work-area className="flex min-h-0 min-w-0 flex-1 flex-col">
            <main
              data-work-surface={contentSurface}
              /*
               * The compact shell's bar is fixed to the bottom of the window
               * (`ADR-0123`), so the card it stands over pays for it: without this
               * the last line of a page is behind the bar.
               */
              className={`relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden ${
                contentSurface === 'card'
                  ? 'rounded-content-card border border-border-content bg-bg-content shadow-content'
                  : 'bg-transparent'
              }`}
            >
              <ContentCardViewport>{children}</ContentCardViewport>
            </main>
          </div>
          {chat.isOpen && (
            <div
              data-chat-slot
              className="contents lg:relative lg:block lg:h-auto lg:w-[var(--app-chat-width)] lg:shrink-0"
            >
              <ChatPanel />
              <button
                type="button"
                aria-label={`调整对话宽度，当前 ${String(chatWidth)} 像素`}
                title="拖动调整对话宽度，双击恢复"
                onPointerDown={startChatResize}
                onPointerMove={moveChatResize}
                onPointerUp={finishChatResize}
                onPointerCancel={finishChatResize}
                onDoubleClick={() => resizeChat(360)}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowLeft') {
                    event.preventDefault();
                    resizeChat(chatWidth + 8);
                  }
                  if (event.key === 'ArrowRight') {
                    event.preventDefault();
                    resizeChat(chatWidth - 8);
                  }
                }}
                data-resize-edge="chat"
                className="absolute inset-y-2 -left-1 z-20 hidden w-2 cursor-col-resize touch-none rounded-full hover:bg-border-subtle/70 focus-visible:bg-border-subtle/70 focus-visible:outline-none lg:block"
              />
            </div>
          )}
        </div>
        {/*
          Below `lg` the rail has no room to be a column, so the same
          destinations stand at the bottom of the window and the rail opens as a
          drawer (`ADR-0123`).
        */}
        <CompactBar />
        {/*
          A folder that changed under the reader, in the other corner: what is due
          is a promise (`ADR-0042`), this is a fact (`ADR-0004`), and they are
          never competing for the same glance.
        */}
        <ExternalChangeNotice />
        {/*
          Hover previews belong to the window for the same reason: a link is a
          link wherever it is drawn, and the layer finds them by attribute
          (`ADR-0056`).
        */}
        <LinkPreviewLayer />
        {/*
          The commands that belong to the window and act on the editor the user was
          last in — folding the whole document, for now (`ADR-0062`).
        */}
        <EditorCommands />
        {/*
          What plugins contribute and answer (`ADR-0134`): a row per enabled plugin
          that asked for a command, and one corner where a plugin's answer to a
          command the user ran can be read. A capture-triggered run says nothing
          here — the entry it wrote is in the timeline, and the settings list it.
        */}
        <PluginCommands />
        <PluginScheduler />
        <PluginRunNotice />
      </div>
    </NoteOutlineProvider>
  );
};

export default Layout;
