import { useMemo } from 'react';
import { useNoteRepository } from '@/app/providers/use-workspace-repositories';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useDocumentEdit, type DocumentEdit } from '@/features/ai-assist/use-document-edit';
import type { ChatContextItem } from '../model/context';

/** The chat's third verb: change the document on screen (`F-IA-009`). */
export interface ChatRevise {
  /** Whether there is a document to change at all. */
  readonly isAvailable: boolean;
  /** The pass, for the review to render. */
  readonly edit: DocumentEdit;
  /**
   * Asks for a pass over the open document.
   * @param instruction - What should change.
   */
  readonly revise: (instruction: string) => void;
}

/**
 * Changing the document that is on screen (`F-IA-009` US-IA-009.4).
 *
 * The third verb, and the only one that *modifies* what the user already has —
 * so it is the one that is never direct (`ADR-0026`): the instruction produces a
 * pass, the pass is shown change by change, and the accepted ones are written
 * through the ordinary undoable path. The machinery is `F-IA-007`'s, reused
 * rather than re-implemented, so "让 agent 改一遍" behaves the same wherever the
 * instruction was typed.
 *
 * The document comes from the context chips — the note the route is showing —
 * which is what makes this honest: the chat can only change what it has said out
 * loud that it can see.
 *
 * @param items - The chips, as the dock shows them.
 * @returns Whether a document is open, the pass, and the way to ask for one.
 */
export const useChatRevise = (items: readonly ChatContextItem[]): ChatRevise => {
  const noteRepository = useNoteRepository();
  const ai = useAiAssist();

  const open = useMemo(() => {
    const item = items.find((candidate) => candidate.id.startsWith('note:'));
    const source = item?.sources[0];
    if (item === undefined || source === undefined) {
      return null;
    }
    return { slug: item.id.slice('note:'.length), title: source.label, text: source.text };
  }, [items]);

  const edit = useDocumentEdit({
    title: open?.title ?? '',
    read: () => open?.text ?? '',
    run: ai.run,
    onApply: async (text) => {
      if (open !== null) {
        await noteRepository.save(open.slug, text);
      }
    },
  });

  return {
    isAvailable: open !== null,
    edit,
    revise: (instruction: string) => {
      if (open !== null) {
        edit.ask(instruction);
      }
    },
  };
};
