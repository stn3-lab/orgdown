import { useMemo } from 'react';
import { useRequest } from 'ahooks';
import { useLocation } from 'react-router-dom';
import {
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { chatContextOf, type ChatContextItem } from '../model/context';
import { useChatPanel } from '../store/chat-panel-context';

/** The note a route names, or `null` when the route is not one. */
const noteSlugOf = (pathname: string): string | null => {
  const match = /^\/notes\/([^/]+)$/u.exec(pathname);
  return match === null ? null : decodeURIComponent(match[1] as string);
};

/**
 * Reads what the chat can see on this page (`F-IA-009`).
 *
 * The dock is on every page, so it asks the *route* what it is standing on and
 * reads only the document that route names. Nothing else is fetched: a chat that
 * quietly read the workspace would make every chip a lie (`ADR-0026`).
 *
 * @returns The chips, and whether the open document is still being read.
 */
export const useChatContext = (): {
  readonly items: readonly ChatContextItem[];
  readonly isLoading: boolean;
} => {
  const location = useLocation();
  const noteRepository = useNoteRepository();
  const chat = useChatPanel();
  // A note edited in another program is a different document (`F-DP-005`).
  const revision = useWorkspaceRevision();
  const slug = noteSlugOf(location.pathname);

  const { data, loading } = useRequest(
    async () => (slug === null ? null : noteRepository.read(slug)),
    { refreshDeps: [slug, noteRepository, revision] },
  );

  const items = useMemo<readonly ChatContextItem[]>(
    () => [
      ...chatContextOf({
        pathname: location.pathname,
        openNote:
          data === null || data === undefined
            ? null
            : { slug: data.slug, title: data.title, body: data.body },
      }),
      // What the page itself offered, after what the route already says: the
      // route names the place, the page knows what is in it.
      ...chat.declared,
    ],
    [location.pathname, data, chat.declared],
  );

  return { items, isLoading: loading };
};
