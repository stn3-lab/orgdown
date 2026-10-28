import React from 'react';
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

  return (
    /*
     * One plane, one card (`docs/design-system.md`): a soft stage, a rail that
     * paints nothing, and a white work card resting above it. The host owns the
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
     * standing beside keeps its own width. It paints no card of its own — the
     * work card stays the only raised surface.
     */
    <div className="app-canvas flex h-screen overflow-hidden text-text-primary">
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
        className="relative z-10 m-2 min-h-0 min-w-0 flex-1 overflow-hidden rounded-content-card border border-border-content bg-bg-content shadow-content lg:my-3 lg:mr-3 lg:mb-3 lg:ml-2.5"
      >
        <ContentCardViewport>
          {/*
            The strip stands at the top of the content card (`ADR-0089`): the
            documents it names are drawn below it, and it is the window's rather
            than any page's. It draws nothing when nothing is open.
          */}
          <DocumentTabs onClosed={land} />
          {children}
        </ContentCardViewport>
      </main>
      {chat.isOpen && <ChatPanel />}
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
