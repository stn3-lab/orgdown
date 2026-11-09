import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  NoteOutlineContext,
  type RegisteredNoteOutline,
} from './note-outline-context';

/**
 * Shares the open document's map with the window's rail.
 *
 * The note page owns the outline because it owns the editor and knows how to
 * move the caret. The rail owns the surface because a document's map belongs
 * to the same navigation column as every other first-level subject.
 *
 * @param props - Provider props.
 * @returns The note outline provider.
 */
const NoteOutlineProvider = ({ children }: { readonly children: ReactNode }) => {
  const [outline, setOutline] = useState<RegisteredNoteOutline | null>(null);
  const publish = useCallback((next: RegisteredNoteOutline): void => {
    setOutline(next);
  }, []);
  const clear = useCallback((slug: string): void => {
    setOutline((current) => (current?.slug === slug ? null : current));
  }, []);
  const value = useMemo(() => ({ outline, publish, clear }), [clear, outline, publish]);

  return <NoteOutlineContext.Provider value={value}>{children}</NoteOutlineContext.Provider>;
};

export default NoteOutlineProvider;
