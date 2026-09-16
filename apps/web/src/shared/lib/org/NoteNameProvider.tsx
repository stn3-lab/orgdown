import type { ReactNode } from 'react';
import { NoteNameContext, type NoteLookup } from './note-names';

/**
 * Puts a workspace's name resolution in scope for the text below it (`ADR-0153`).
 *
 * A component of its own so that `note-names.ts` stays free of components: the
 * types, the fallback and the hook are read by modules that never render
 * anything, and a file that exports both is a file fast refresh cannot handle.
 *
 * @param props - The lookup, and the tree it applies to.
 * @returns The provider.
 */
export const NoteNameProvider = ({
  lookup,
  children,
}: {
  /** The workspace's own answers, from `resolveNoteSlug` and its notes. */
  readonly lookup: NoteLookup;
  /** The surfaces below it. */
  readonly children: ReactNode;
}) => <NoteNameContext.Provider value={lookup}>{children}</NoteNameContext.Provider>;
