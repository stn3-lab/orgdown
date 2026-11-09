import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspace } from '@/app/providers/workspace-context';
import { resumePath, useOpenDocuments } from '@/features/open-documents';
import ChatHome from '@/features/universal-chat/components/ChatHome';
import { PageShell } from '@/shared/components/layouts/PageFrame';
import { DEFAULT_WORKSPACE_SETTINGS } from '@/shared/lib/settings/workspace-settings';
import { hasSeenWelcome } from '@/shared/lib/settings/welcome';
import { requestsAppHome } from '@/shared/lib/navigation/app-home';

/**
 * What the application opens on (`F-IA-009`, `ADR-0026`, `ADR-0280`).
 *
 * The first visit on a device is the welcome screen: there is no workspace to
 * resume and nothing to write into yet, so the start address explains what the
 * application is about to ask for before it asks. After that the workspace
 * decides — resume the note that was in front (`AC-OE-005.4`), open the
 * timeline, or stand the chat at home — and a query string always means the
 * reader named something, so it is handed on rather than swallowed.
 *
 * @returns The surface the workspace prefers.
 */
const HomePage = () => {
  const { status, settings, seed } = useWorkspace();
  const documents = useOpenDocuments();
  const location = useLocation();

  /*
   * While the workspace is still resolving, its settings are not known yet, so
   * neither surface is chosen — showing the wrong one and swapping it would be
   * worse than a moment of "reading".
   */
  if (status === 'resolving') {
    return (
      <PageShell className="flex min-h-full w-full items-center justify-center px-6">
        <p className="text-small text-text-disabled">正在读取…</p>
      </PageShell>
    );
  }

  /*
   * The first visit on this device is the welcome screen (`ADR-0280`). It is
   * asked before anything else because there is nothing to resume and nowhere
   * to write yet; a query string still wins, since it names something the
   * reader asked for.
   *
   * A development dataset is not a first visit: it is a workspace somebody has
   * already written in (`docs/guides/dev-datasets.md`), and a probe that opened
   * the welcome instead of the workspace would be measuring the wrong screen.
   */
  if (location.search === '' && seed == null && !hasSeenWelcome()) {
    return <Navigate to="/welcome" replace />;
  }

  /*
   * 进入随记 is the other answer the workspace can give (`ADR-0280`): a reader
   * whose first act of the day is to write asked not to be returned to
   * whatever was open. It wins over the resume below because it names the
   * place rather than the memory.
   */
  const startup = settings.startup ?? DEFAULT_WORKSPACE_SETTINGS.startup;
  if (startup === 'journal') {
    return <Navigate to={{ pathname: '/timeline', search: location.search }} replace />;
  }

  /*
   * Resume what was open (`F-OE-005` US1, AC-OE-005.4).
   *
   * This is the one address that means "wherever I was", so this is where the
   * question is asked: the note that was in front is where that is, and it is
   * handed back the moment the workspace file has been read. It is decided
   * *during* the render rather than in an effect because the answer replaces the
   * redirect below it — an effect would race the hand-over and lose, which is
   * how a restart used to land on the timeline with the note open beside it.
   *
   * A query string means the opposite of "wherever I was": `?entry=…` names
   * something, so it is handed on rather than swallowed, exactly as the chat at
   * home does with it.
   */
  const resume =
    !requestsAppHome(location.state) && location.search === ''
      ? resumePath(location.pathname, documents?.active ?? null)
      : null;
  if (resume !== null) {
    return <Navigate to={resume} replace />;
  }

  if ((settings.chatPlacement ?? 'dock') === 'home') {
    /*
     * "Take me home" is what an empty start address means. A query string means
     * the opposite — `?entry=…`, `?q=…` name something specific — so it is
     * handed to the timeline rather than swallowed by the chat.
     */
    return location.search === '' ? (
      <ChatHome />
    ) : (
      <Navigate to={{ pathname: '/timeline', search: location.search }} replace />
    );
  }

  return <Navigate to={{ pathname: '/timeline', search: location.search }} replace />;
};

export default HomePage;
