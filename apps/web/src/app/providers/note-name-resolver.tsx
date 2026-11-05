import { useMemo, type ReactNode } from 'react';
import { useRequest } from 'ahooks';
import { resolveNoteSlug, type NoteIdentity } from '@orgdown/orgdown-core';
import { NoteNameProvider } from '@/shared/lib/org/NoteNameProvider';
import type { NoteLookup } from '@/shared/lib/org/note-names';
import {
  useJournalRepository,
  useWorkspaceRevision,
} from './use-workspace-repositories';

/**
 * Answers "which note is called that" for every surface that renders a link
 * (`F-OE-009` AC-OE-009.1, `ADR-0153`).
 *
 * It sits above the routes because the answer is the same on every page, and
 * because the surfaces that need it are shared components that cannot reach a
 * repository themselves. The list comes from the link graph's own snapshot
 * (`noteIdentities`), so a title here is the same title the graph compared
 * against — and the graph is read on every page anyway, so this adds a question
 * rather than a read.
 *
 * Before the list arrives, names resolve to their own slug: that is what the
 * application writes when it links to a document it knows, so the fallback is
 * the previous behaviour rather than a second one.
 *
 * @param props - The tree that may render links.
 * @returns The provider.
 */
export const NoteNameResolver = ({
  children,
}: {
  readonly children: ReactNode;
}) => {
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const { data } = useRequest(async () => repository.noteIdentities(), {
    refreshDeps: [repository, revision],
  });

  const notes: readonly NoteIdentity[] = useMemo(() => data ?? [], [data]);
  const lookup = useMemo<NoteLookup>(() => {
    /*
     * Built once per read rather than once per link: a document with fifty links
     * should not scan the notes fifty times, and both answers come from the same
     * list — otherwise a link could resolve to a note the other half believes is
     * missing.
     */
    const slugs = new Set(notes.map((note) => note.slug.toLowerCase()));
    const bySlug = new Map(notes.map((note) => [note.slug, note]));
    return {
      slugOf: (name) => resolveNoteSlug(notes, name),
      has: (slug) => slugs.has(slug.toLowerCase()),
      titleOf: (slug) => bySlug.get(slug)?.title ?? slug,
      subtitleOf: (slug) => bySlug.get(slug)?.subtitle ?? null,
    };
  }, [notes]);

  return <NoteNameProvider lookup={lookup}>{children}</NoteNameProvider>;
};
