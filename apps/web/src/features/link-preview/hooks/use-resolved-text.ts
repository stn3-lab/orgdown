import { resolveIncludes, splitDocument } from '@orgdown/orgdown-core';
import { useEffect, useMemo, useState } from 'react';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useWorkspaceRevision } from '@/app/providers/use-workspace-repositories';

/** What a surface gets back: the text, and whether the text is not here yet. */
export interface ResolvedText {
  /** The document, with every `#+INCLUDE:` expanded into what it named. */
  readonly text: string;
  /**
   * Whether this document asks for another file that has not been read yet.
   *
   * A surface that draws an excerpt of a document has to know this: until the
   * answer is in, the honest thing to show is nothing at all, because the text
   * it *has* is the file — a directive line — rather than the writing.
   */
  readonly pending: boolean;
}

/**
 * A document's text with its includes expanded, for surfaces that show an
 * excerpt rather than a whole page (`F-OE-006` US5).
 *
 * The hover preview answers "is this the thing I want?" from a document's first
 * lines, and it reads the text it was given — which is the file as written. An
 * entry or a note that opens with `#+INCLUDE:` would therefore answer with the
 * directive, so the passage is put in its place before the excerpt is cut
 * (`ADR-0168` §4).
 *
 * Two rules are worth stating because they are what the caller sees:
 *
 * * **a document with no include costs nothing** — the text is scanned, the
 *   answer is the text itself, and there is no state to wait for;
 * * **a directive that cannot be expanded stays as written** — that is the
 *   resolver's rule (`resolveIncludes`), and an excerpt that quietly dropped
 *   the line would be showing a document that is not the one on disk.
 *
 * @param text - The document as written.
 * @returns The text to excerpt, and whether it is ready.
 */
export const useResolvedText = (text: string): ResolvedText => {
  const { storage } = useWorkspace();
  const revision = useWorkspaceRevision();
  const asks = useMemo(
    () => splitDocument(text).some((slice) => slice.kind === 'include'),
    [text],
  );
  const [resolved, setResolved] = useState<string | null>(null);

  const read = useMemo(
    () => (path: string): Promise<string | null> =>
      storage.readText(path).then(
        (found) => found ?? null,
        () => null,
      ),
    [storage],
  );

  useEffect(() => {
    if (!asks) {
      setResolved(null);
      return;
    }
    let cancelled = false;
    void resolveIncludes(text, read).then((resolution) => {
      if (!cancelled) {
        setResolved(resolution.text);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [asks, text, read, revision]);

  return asks && resolved === null
    ? { text: '', pending: true }
    : { text: resolved ?? text, pending: false };
};
