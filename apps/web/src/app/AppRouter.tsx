import { useState } from 'react';
import { useRequest } from 'ahooks';
import {
  Routes,
  Route,
  Outlet,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import Layout from '@/shared/components/layouts/Layout';
import JournalPage from '@/pages/JournalPage';
import SettingsPage from '@/pages/SettingsPage';
import WelcomePage from '@/pages/WelcomePage';
import HomePage from '@/pages/HomePage';
import NotesPage from '@/pages/NotesPage';
import NoteSurfacePage from '@/pages/NoteSurfacePage';
import TasksPage from '@/pages/TasksPage';
import InsightPage from '@/pages/InsightPage';
import { useCommand } from '@/features/commands';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import { useShellCapture } from '@/features/quick-capture/hooks/use-shell-capture';
import { QuickSwitcher, type QuickTarget } from '@/features/quick-switcher';
import { nudgeDrop, stepDocument, useOpenDocuments, useTabLanding } from '@/features/open-documents';
import { useNoteRepository } from '@/app/providers/use-workspace-repositories';
import SavedViewCommands from '@/features/journal-search/components/SavedViewCommands';
import {
  SYSTEM_DESTINATIONS,
  systemLocationAt,
  systemRoutePath,
} from '@/shared/lib/navigation/system-destinations';
import SeedBanner from './components/SeedBanner';

/**
 * AppLayout component that wraps page content with a common Layout.
 * It uses React Router's Outlet to render nested routes.
 * @returns {JSX.Element} The layout component wrapping the current route's content.
 */
function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const chat = useChatPanel();
  const noteRepository = useNoteRepository();
  const documents = useOpenDocuments();
  const land = useTabLanding();
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const systemLocation = systemLocationAt(location.pathname);
  /*
   * The window's own history (`ADR-0292`).
   *
   * `Alt+←/→` is the pair a browser gives a page, and the pair this window now
   * offers on every screen. `Mod+[` would be the other familiar one, and it is
   * CodeMirror's `indentLess` while a document is open — a chord cannot mean
   * two things. Where the editor has already taken a chord, the window leaves
   * it alone (`CommandProvider` reads `defaultPrevented`), so this fires
   * between documents and from pages rather than mid-sentence.
   */
  useCommand({
    id: 'app.back',
    title: '后退',
    keywords: ['back', 'history', 'previous', '后退', '返回'],
    shortcut: 'Alt+ArrowLeft',
    inEditor: true,
    run: () => navigate(-1),
  });

  useCommand({
    id: 'app.forward',
    title: '前进',
    keywords: ['forward', 'history', 'next', '前进', '向前'],
    shortcut: 'Alt+ArrowRight',
    inEditor: true,
    run: () => navigate(1),
  });

  /*
   * The chords that walk the strip.
   *
   * `Ctrl+Tab` is what a desktop application uses and what a **browser keeps
   * for itself** — a page cannot have it. So the chord is `Mod+Alt+←/→`: next
   * and previous tab, the same two directions in both shapes of OrgDown
   * (`ADR-0089`).
   */
  useCommand({
    id: 'app.nextTab',
    title: '下一篇打开的文稿',
    keywords: ['next', 'tab', 'document', '下一个标签', '下一篇'],
    shortcut: 'Mod+Alt+ArrowRight',
    inEditor: true,
    run: () => {
      const next = stepDocument(documents ?? { tabs: [], active: null }, 1);
      if (next.active !== null && next.active !== documents?.active) {
        navigate(`/notes/${encodeURIComponent(next.active)}`);
      }
    },
  });

  useCommand({
    id: 'app.previousTab',
    title: '上一篇打开的文稿',
    keywords: ['previous', 'tab', 'document', '上一个标签', '上一篇'],
    shortcut: 'Mod+Alt+ArrowLeft',
    inEditor: true,
    run: () => {
      const next = stepDocument(documents ?? { tabs: [], active: null }, -1);
      if (next.active !== null && next.active !== documents?.active) {
        navigate(`/notes/${encodeURIComponent(next.active)}`);
      }
    },
  });

  /*
   * The strip's other acts, in the palette (`F-OE-005` AC-OE-005.1/6).
   *
   * A drag and a `×` are what a pointer does; these are the same decisions for
   * somebody driving the keyboard, and the rule they lean on is the one the
   * strip already follows: a pinned note is never closed by a command that
   * closes *other* tabs (`ADR-0109` §2).
   */
  useCommand({
    id: 'app.togglePinNote',
    title: '固定或取消固定当前文稿',
    keywords: ['pin', 'favourite', '固定', '收藏', '取消固定'],
    run: () => {
      if (documents?.active != null) {
        documents.togglePin(documents.active);
      }
    },
  });

  useCommand({
    id: 'app.closeOtherTabs',
    title: '关闭其他标签',
    keywords: ['close', 'others', 'tab', '关闭其他', '标签'],
    run: () => {
      land(documents?.closeOthers() ?? null);
    },
  });

  useCommand({
    id: 'app.closeAllTabs',
    title: '关闭全部标签',
    keywords: ['close', 'all', 'tab', '关闭全部', '标签'],
    run: () => {
      land(documents?.closeAll() ?? null);
    },
  });

  /*
   * Moving the tab in front, one place at a time (`AC-OE-005.1`).
   *
   * The same model the drag uses, so a tab moved from the keyboard is a tab
   * moved: crossing the divider pins or unpins it, because that is what the
   * place means.
   */
  const nudgeTab = (step: number): void => {
    if (documents?.active == null) {
      return;
    }
    const drop = nudgeDrop(documents, documents.pinned, step);
    if (drop === null) {
      return;
    }
    documents.move(documents.active, drop);
  };

  useCommand({
    id: 'app.moveTabBackward',
    title: '把这个标签往前移',
    keywords: ['move', 'tab', 'reorder', '标签', '往前', '前移'],
    run: () => {
      nudgeTab(-1);
    },
  });

  useCommand({
    id: 'app.moveTabForward',
    title: '把这个标签往后移',
    keywords: ['move', 'tab', 'reorder', '标签', '往后', '后移'],
    run: () => {
      nudgeTab(1);
    },
  });

  /*
   * Back to the note that was just closed (`AC-OE-005.5`).
   *
   * The chord is the one every application has for this: `⌘⇧T` is "Reopen closed
   * editor" in VS Code (R72) and "reopen closed tab" in a browser, so a reader
   * who closed one by accident already knows what to press.
   */
  useCommand({
    id: 'app.reopenClosedNote',
    title: '重新打开刚关掉的文稿',
    keywords: ['reopen', 'closed', 'tab', '重新打开', '关闭', '刚才'],
    shortcut: 'Mod+Shift+T',
    run: () => {
      const reopened = documents?.reopenClosed() ?? null;
      if (reopened !== null) {
        navigate(`/notes/${encodeURIComponent(reopened)}`);
      }
    },
  });

  /*
   * The notes are read **when the switcher opens**, not when the application
   * does: a list of notes costs a read per file, and every page would pay it for
   * a list most visits never ask for (`ADR-0020` makes the same argument about
   * the file times).
   */
  const { data: targets, loading, run: loadNotes } = useRequest(
    async (): Promise<readonly QuickTarget[]> => {
      const [notes, times] = await Promise.all([
        noteRepository.list(),
        noteRepository.modifiedTimes(),
      ]);
      return notes.map((note) => ({
        slug: note.slug,
        title: note.title,
        // The other names it answers to, so the switcher finds it by one
        // (`ADR-0196`, `ADR-0197`).
        aliases: note.aliases,
        modified: times.get(note.slug) ?? null,
        // The workspace's favourites lead the list, and say why (`US-OE-005.8`).
        pinned: documents?.pinned.includes(note.slug) ?? false,
        // And what was just closed is offered next (`AC-OE-005.5`).
        recentlyClosed: documents?.recentlyClosed.includes(note.slug) ?? false,
      }));
    },
    { manual: true },
  );

  /*
   * Inside the desktop shell the same two chords are registered by the shell,
   * which is the only layer that can see them when our window does not have
   * focus (`ADR-0012` §7). A chord that arrives while it does is handed back
   * here, so the in-application behaviour — the selection, the origin it
   * records — is unchanged by the shell existing.
   */
  useShellCapture();

  /*
   * Navigation is registered here because these commands exist on every page,
   * and because routing is what they act on (`F-OE-002`).
   */
  useCommand({
    id: 'app.openJournal',
    title: '打开随记',
    keywords: ['journal', 'inbox', 'timeline', '日记', '随记'],
    shortcut: SYSTEM_DESTINATIONS.journal.shortcut,
    // Always the timeline, whatever the start address happens to show
    // (`ADR-0026`): the command says which place, not which route is first.
    run: () => navigate(SYSTEM_DESTINATIONS.journal.path),
  });

  useCommand({
    id: 'app.openTasks',
    title: '打开待办',
    keywords: ['tasks', 'todo', '待办'],
    shortcut: SYSTEM_DESTINATIONS.tasks.shortcut,
    run: () => navigate(SYSTEM_DESTINATIONS.tasks.path),
  });

  useCommand({
    id: 'app.openNotes',
    title: '打开文稿',
    keywords: ['notes', 'notes', '文稿', '文档'],
    shortcut: SYSTEM_DESTINATIONS.notes.shortcut,
    run: () => navigate(SYSTEM_DESTINATIONS.notes.path),
  });

  /*
   * One place for the week: its numbers and its calendar are one page now
   * (`ADR-0288`), so one chord reaches it. The former 回看 · 时间 / 整理 / 发现
   * commands are gone with the tabs they switched.
   */
  useCommand({
    id: 'app.openInsight',
    title: '打开光阴',
    keywords: ['insight', 'stats', 'calendar', '统计', '日历', '光阴', '时间'],
    shortcut: SYSTEM_DESTINATIONS.insight.shortcut,
    run: () => navigate(SYSTEM_DESTINATIONS.insight.path),
  });

  /*
   * Settings are the workspace's, and the rail carries them on every page, so
   * the command does too. They are a page now (`ADR-0266`), which is what lets
   * the shortcut arrive at an address rather than open a sheet over whatever
   * happened to be on screen.
   */
  useCommand({
    id: 'app.settings',
    title: '设置',
    keywords: ['settings', 'preferences', '设置'],
    shortcut: SYSTEM_DESTINATIONS.settings.shortcut,
    run: () => navigate(SYSTEM_DESTINATIONS.settings.path),
  });

  /*
   * The docked chat (`F-IA-009`): one chord that works on every page, which is
   * the whole point of it living in the window rather than in a route.
   */
  useCommand({
    id: 'app.chat',
    title: chat.isOpen ? '收起对话' : '打开对话',
    keywords: ['chat', 'ask', 'assistant', '对话', '问一问'],
    shortcut: 'Mod+I',
    run: () => chat.toggle(),
  });

  /*
   * The quick switcher (`F-OE-005` US-OE-005.6): `Cmd+P` is the chord people
   * already have in their fingers from every other editor, and it is offered
   * `inEditor` because leaving for another note is something a writer does
   * *while writing*.
   */
  useCommand({
    id: 'app.quickSwitcher',
    title: '跳到文稿…',
    keywords: ['switcher', 'quick', 'open', 'note', '跳转', '文稿', '快速'],
    shortcut: 'Mod+P',
    inEditor: true,
    run: () => {
      setIsSwitcherOpen(true);
      loadNotes();
    },
  });

  return (
    <Layout
      contentSurface={systemLocation?.surface ?? 'card'}
      footerNotice={<SeedBanner />}
    >
      {/* The workspace's saved views are palette entries (`ADR-0266`). */}
      <SavedViewCommands />
      <Outlet />
      {/*
        The switcher is the window's, like the chat: it
        is opened by a chord from any page, and the note it opens replaces
        whatever the page was — so it lives above the outlets rather than inside
        one of them.
      */}
      <QuickSwitcher
        open={isSwitcherOpen}
        targets={targets ?? []}
        loading={loading}
        onOpen={(target) => {
          navigate(`/notes/${encodeURIComponent(target.slug)}`);
        }}
        onClose={() => setIsSwitcherOpen(false)}
      />
    </Layout>
  );
}

/**
 * Keeps old cluster links working while the note owns those views.
 *
 * The query is preserved so an old citation or canvas address still opens the
 * reading it named.
 */
const LegacyClusterNoteRedirect = () => {
  const { slug = '' } = useParams();
  const location = useLocation();

  return (
    <Navigate
      to={`/notes/${encodeURIComponent(slug)}${location.search}${location.hash}`}
      replace
    />
  );
};

/**
 * The addresses of the old three readings, and of the calendar and 洞察 pages
 * before them, all land on 光阴 (`ADR-0288`).
 *
 * The query and the hash travel with the redirect because they *are* the view:
 * a scale and an anchor say which week somebody meant to open, and a hash names
 * the section a link pointed at.
 */
const InsightRedirect = () => {
  const location = useLocation();
  return (
    <Navigate
      to={{ pathname: '/insight', search: location.search, hash: location.hash }}
      replace
    />
  );
};

/**
 * Defines the main application routes.
 * It uses a shared AppLayout for routes that require it.
 * @returns {JSX.Element} The configured application routes.
 */
const AppRoutes = () => (
  <Routes>
    {/*
      The welcome stands outside the layout on purpose (`ADR-0280`): on a first
      visit there is no workspace to navigate yet, so the rail, the card and
      the compact bar would all be doors into an empty room. It is still a
      route, so it can be linked to and returned to.
    */}
    <Route path="welcome" element={<WelcomePage />} />
    <Route element={<AppLayout />}>
      {/* The start address: the timeline, or the chat when the workspace asks. */}
      <Route index element={<HomePage />} />
      {/* Collection and item routes follow the RESTful convention in AGENTS.md. */}
      <Route path={systemRoutePath(SYSTEM_DESTINATIONS.journal)} element={<JournalPage />} />
      <Route path="journal" element={<Navigate to="/timeline" replace />} />
      <Route path={systemRoutePath(SYSTEM_DESTINATIONS.tasks)} element={<TasksPage />} />
      {/*
        One page for the week (`ADR-0288`): what the time went on, and what is
        coming. The calendar and the statistics are views of the same files
        (`ADR-0028`), so they share one scroll rather than two tabs.
      */}
      <Route path={systemRoutePath(SYSTEM_DESTINATIONS.insight)} element={<InsightPage />} />
      <Route path="calendar" element={<InsightRedirect />} />
      <Route path="insights" element={<InsightRedirect />} />
      {/* The three readings that used to share this place keep their addresses. */}
      <Route path="review" element={<InsightRedirect />} />
      <Route path="review/*" element={<InsightRedirect />} />
      <Route path={systemRoutePath(SYSTEM_DESTINATIONS.notes)} element={<NotesPage />} />
      <Route
        path={`${systemRoutePath(SYSTEM_DESTINATIONS.notes)}/:slug`}
        element={<NoteSurfacePage />}
      />
      <Route path={systemRoutePath(SYSTEM_DESTINATIONS.settings)} element={<SettingsPage />} />
      {/*
        References and the canvas are readings of one note (`ADR-0262`), not a
        second destination. The old cluster addresses remain redirects so links
        written before the model was clarified still arrive.
      */}
      <Route path="clusters" element={<Navigate to="/notes" replace />} />
      <Route path="clusters/:slug" element={<LegacyClusterNoteRedirect />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
);

export default AppRoutes;
