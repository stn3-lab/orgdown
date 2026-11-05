import { useCallback } from 'react';
import { attachmentLink } from '@orgdown/orgdown-core';
import { useAttachmentRepository } from '@/app/providers/use-workspace-repositories';
import { extensionForFile } from '@/entities/attachment/model/extension-for-file';
import { refusalFor, type AttachmentRefusal } from '../model/storable-attachment';

/** Storing files, without saying where the links end up. */
export interface AttachmentStore {
  /**
   * Stores every file worth keeping and hands back a link for each.
   *
   * The links come back rather than a rewritten string because the callers do
   * not hold the text: a composer holds a draft, and the note editor holds a
   * `CodeMirror` document it must not copy. What they share is this rule — the
   * file is written **before** a link to it exists (`ADR-0012` §6), so a draft or
   * a document never points at something that is not there yet.
   *
   * What it turned away comes back with them (`ADR-0145`): the store is the one
   * place that knows which file was dropped and why, and a surface that has to
   * guess the reason would either say nothing or say the wrong thing.
   *
   * @param files - Files as the clipboard, the microphone or a drop handed them
   *   over.
   * @returns One Org link per stored file in the order they were given, and what
   *   was refused.
   */
  readonly store: (files: readonly File[]) => Promise<StoreOutcome>;
}

/** What storing a group of files produced. */
export interface StoreOutcome {
  /** One Org link per stored file, in the order they were given. */
  readonly links: readonly string[];
  /** The files that were not stored, and why. */
  readonly refused: readonly AttachmentRefusal[];
}

/**
 * Puts files where attachments live, and answers with their links.
 *
 * Shared by the capture box and the note editor (`F-CI-002` AC4, `F-CI-005`,
 * `ADR-0080`): a screenshot pasted into a note and one pasted into an entry are
 * the same act, and so is a recording. Two implementations of it would be two
 * places for the size limit, the naming rule or the order of writing to drift.
 *
 * @returns The store action.
 */
export const useAttachmentStore = (
  options: { readonly noteId?: string } = {},
): AttachmentStore => {
  const repository = useAttachmentRepository();
  const noteId = options.noteId;

  const store = useCallback(
    async (files: readonly File[]): Promise<StoreOutcome> => {
      const refused: AttachmentRefusal[] = [];
      const links: string[] = [];
      for (const file of files) {
        const refusal = refusalFor(file);
        if (refusal !== null) {
          refused.push(refusal);
          continue;
        }
        const path = await repository.save(file, extensionForFile(file), {
          ...(noteId === undefined ? {} : { noteId }),
        });
        // The original name travels as the link's description: the stored name
        // is an identifier, and an identifier is not something to read.
        links.push(attachmentLink(path, file.name));
      }
      return { links, refused };
    },
    [noteId, repository],
  );

  return { store };
};
