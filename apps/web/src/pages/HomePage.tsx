import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspace } from '@/app/providers/workspace-context';
import { resumePath, useOpenDocuments } from '@/features/open-documents';
import ChatHome from '@/features/universal-chat/components/ChatHome';
import { PageShell } from '@/shared/components/layouts/PageFrame';

/**
 * What the application opens on (`F-IA-009`, `ADR-0026`).
 *
 * The start address is the chat when the workspace asks for it, and otherwise
 * hands over to the timeline's own address (`/timeline`). The hand-over carries
 * the query string, so an old `/?entry=…` link still lands on that entry, and
 * the rail's row keeps meaning one thing: it points at the timeline and it is
 * lit wherever the timeline is.
 *
 * @returns The surface the workspace prefers.
 */
const HomePage = () => {
  const { status, settings } = useWorkspace();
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
    location.search === '' ? resumePath(location.pathname, documents?.active ?? null) : null;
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
