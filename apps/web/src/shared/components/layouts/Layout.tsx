import React from 'react';
import { useWorkspace } from '@/app/providers/workspace-context';
import AppSidebar from '@/widgets/app-sidebar/AppSidebar';
import ChatPanel from '@/features/universal-chat/components/ChatPanel';
import ReminderNotice from '@/features/agenda-reminders/components/ReminderNotice';
import LinkPreviewLayer from '@/features/link-preview/components/LinkPreviewLayer';
import ExternalChangeNotice from '@/features/external-change/components/ExternalChangeNotice';
import EditorCommands from '@/features/org-editor/ui/EditorCommands';
import PluginCommands from '@/features/plugins/components/PluginCommands';
import PluginRunNotice from '@/features/plugins/components/PluginRunNotice';
import PluginScheduler from '@/features/plugins/components/PluginScheduler';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import DocumentTabs from '@/features/open-documents/components/DocumentTabs';
import { useTabLanding } from '@/features/open-documents';
import AppChrome from './AppChrome';
import CompactBar from './CompactBar';
import ContentCardViewport from './ContentCardViewport';

/**
 * Props for the Layout component.
 */
interface LayoutProps {
  /** The content to be rendered within the layout. */
  children: React.ReactNode;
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
const Layout: React.FC<LayoutProps> = ({ children, footerNotice }) => {
  const chat = useChatPanel();
  const land = useTabLanding();
  /*
   * Whether the workspace is open is a fact about the window, not about a page:
   * a control that writes settings or reads files means nothing until the
   * carrier has resolved. The shell states it so that a screen can be waited
   * for rather than slept through (`scripts/lib/browser.mjs`, the probes).
   */
  const { status } = useWorkspace();

  return (
    /*
     * One flat plane, one card (`ADR-0268`): the window's chrome stands on the
     * plane above both the rail and the work card, the rail paints nothing, and
     * the white card rests above the plane. The host owns the window, so the
     * application draws no second window edge.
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
     * standing beside keeps its own width. It paints no card of its own — the
     * work card stays the only raised surface.
     */
    <div
      data-workspace-status={status}
      className="app-canvas flex h-screen flex-col overflow-hidden text-text-primary"
    >
      <AppChrome />
      <div
        data-app-shell-row
        className="flex min-h-0 min-w-0 flex-1 gap-2.5 pb-3 pl-3 pr-3"
      >
        <AppSidebar footerNotice={footerNotice} />
        {/*
          `min-h-full` on a page means "at least the card", which is a definite
          height here because this column is one.
        */}
        <main
          /*
           * The compact shell's bar is fixed to the bottom of the window
           * (`ADR-0123`), so the card it stands over pays for it: without this
           * the last line of a page is behind the bar.
           */
          className="relative z-10 min-h-0 min-w-0 flex-1 overflow-hidden rounded-content-card border border-border-content bg-bg-content shadow-content"
        >
          {/*
            The open documents stand on the card's own top edge (`ADR-0270`):
            above the scrollport, so they never move with the content, and on
            the card's surface rather than on the plane, so the strip reads as
            the top of the paper rather than as a second toolbar over it. A
            strip inside the scrollport would leave the screen the moment the
            page moved.
          */}
          <DocumentTabs onClosed={land} />
          <ContentCardViewport>{children}</ContentCardViewport>
        </main>
        {chat.isOpen && <ChatPanel />}
      </div>
      {/*
        Below `lg` the rail has no room to be a column, so the same
        destinations stand at the bottom of the window and the rail opens as a
        drawer (`ADR-0123`).
      */}
      <CompactBar />
      {/*
        What is due belongs to the window, not to a page (`ADR-0042`): a deadline
        does not stop being today because somebody is reading their notes.
      */}
      <ReminderNotice />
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
  );
};

export default Layout;
