import { useCallback } from 'react';
import { insertAtCaret, type Insertion } from '@/shared/lib/text/insert-at-caret';
import type { AttachmentRefusal } from '../model/storable-attachment';
import { useAttachmentStore } from './use-attachment-store';

/** What was pasted, and into which text. */
export interface PasteIntoTextRequest {
  readonly value: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  readonly files: readonly File[];
}

/** What a paste produced. */
export interface PasteResult {
  /** The text with the links in it, or `null` when nothing was stored. */
  readonly insertion: Insertion | null;
  /** What the rule turned away, for the surface to say (`ADR-0145`). */
  readonly refused: readonly AttachmentRefusal[];
}

/** Stores pasted files and writes links where the caret is. */
export interface AttachmentPaste {
  /**
   * Stores every storable file and returns the text with links in it.
   * @param request - Current text, caret and pasted files.
   * @returns The new text and caret — when something was stored — and what was
   *   refused.
   */
  readonly pasteFiles: (request: PasteIntoTextRequest) => Promise<PasteResult>;
}

/**
 * Turns a paste of files into attachment links (`F-CI-002` AC4).
 *
 * Text is left alone: a paste with no files in it is the browser's own business.
 * Files are stored first and linked second, so a link that appears in the draft
 * always points at something that exists.
 *
 * @returns The paste action.
 */
export const useAttachmentPaste = (): AttachmentPaste => {
  const { store } = useAttachmentStore();

  const pasteFiles = useCallback(
    async (request: PasteIntoTextRequest): Promise<PasteResult> => {
      const { links, refused } = await store(request.files);
      if (links.length === 0) {
        return { insertion: null, refused };
      }

      return {
        insertion: insertAtCaret(
          request.value,
          request.selectionStart,
          request.selectionEnd,
          links.join(' '),
        ),
        refused,
      };
    },
    [store],
  );

  return { pasteFiles };
};
