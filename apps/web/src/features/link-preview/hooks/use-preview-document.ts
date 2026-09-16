import { useEffect, useState } from 'react';
import { useJournalRepository } from '@/app/providers/use-workspace-repositories';
import type { PreviewDocument } from '@/entities/journal-entry/api/journal-repository';
import { classifyLink } from '@/shared/lib/org/classify-link';
import { previewTargetOf } from '../model/preview';

/**
 * The document a reference points at, once it has been read (`ADR-0056`).
 *
 * Read on the hover rather than kept for every link on the page: a note with
 * forty references would otherwise load forty documents to show one, and the
 * repository answers this from a snapshot it has already built for the link
 * graph.
 *
 * A reference to something that no longer exists resolves to `null` — a stale
 * link is a fact about somebody's workspace, not an error to report.
 *
 * @param reference - An `orgdown://` reference, or `null` when nothing is being
 *   previewed.
 * @returns The document, or `null` while it is being read or when there is
 *   nothing to show.
 */
export const usePreviewDocument = (reference: string | null): PreviewDocument | null => {
  const journal = useJournalRepository();
  const [found, setFound] = useState<PreviewDocument | null>(null);

  useEffect(() => {
    const target = reference === null ? null : previewTargetOf(classifyLink(reference));
    if (target === null) {
      setFound(null);
      return;
    }

    let cancelled = false;
    /*
     * The previous document goes before the next one arrives: showing the note
     * you just left while the next one is being read would be a card that lies
     * about what the pointer is on.
     */
    setFound(null);
    void journal.documentById(target.kind, target.id).then((document) => {
      if (!cancelled) {
        setFound(document);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [journal, reference]);

  return found;
};
