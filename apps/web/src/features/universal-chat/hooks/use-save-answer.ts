import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { answerNoteOf, answerSectionOf } from '@/features/ai-search/model/answer-note';
import type { WorkspaceAnswer } from '@/features/ai-search/hooks/use-workspace-answer';
import { useNoteRepository } from '@/app/providers/use-workspace-repositories';

/** An output an answer was just written into. */
export interface AnswerDestination {
  /** Slug of the new note, for a link. */
  readonly slug: string;
  /** Its title, as the file names it. */
  readonly title: string;
  /** Whether a note was created, or the answer joined one that existed. */
  readonly kind: 'created' | 'appended';
}

/** Writing an exchange into the notes (`F-IA-003`). */
export interface SaveAnswerState {
  /** Where the last exchange went, or `null`. */
  readonly outcome: AnswerDestination | null;
  /**
   * Writes the exchange as a new output.
   * @param turns - The exchange, oldest first.
   */
  readonly save: (turns: readonly WorkspaceAnswer[]) => Promise<void>;
  /** Whether the picker for an existing note is open. */
  readonly isPicking: boolean;
  /** Asks which note the exchange belongs in. */
  readonly startAppend: () => void;
  /** Closes the picker without choosing. */
  readonly cancelAppend: () => void;
  /**
   * Adds the exchange to a note, as a section.
   * @param slug - Note to add it to.
   * @param title - Its title, for the confirmation.
   * @param turns - The exchange, oldest first.
   */
  readonly appendTo: (
    slug: string,
    title: string,
    turns: readonly WorkspaceAnswer[],
  ) => Promise<void>;
  /** Forgets where the last one went. */
  readonly clear: () => void;
}

/**
 * Saves an answer as an output (`F-IA-003`, `ADR-0026`, `ADR-0027`).
 *
 * The notes are the other half of the chat's job — an answer that only exists on
 * screen is gone the moment the panel closes — so this writes the exchange, with
 * the sources it was given, as a new note. Creating is a direct write
 * (`ADR-0026`): the user asked for it, and the note opens as a draft
 * (`ADR-0027`).
 *
 * Keeping an exchange has two shapes, and this owns both: a new note for a new
 * subject, or a section of the note that subject already has (`answerSectionOf`).
 *
 * It reports where the note went instead of navigating: the dock is beside the
 * work the user is in the middle of, and yanking them to another page is not what
 * "save this" asked for.
 *
 * @returns Where the last exchange was written, and the way to write one.
 */
export const useSaveAnswer = (): SaveAnswerState => {
  const noteRepository = useNoteRepository();
  const [outcome, setOutcome] = useState<AnswerDestination | null>(null);
  const [isPicking, setIsPicking] = useState(false);

  const save = useMemoizedFn(async (turns: readonly WorkspaceAnswer[]) => {
    if (turns.length === 0) {
      return;
    }
    const note = await noteRepository.create(answerNoteOf(turns));
    setOutcome({ slug: note.slug, title: note.title, kind: 'created' });
  });

  const appendTo = useMemoizedFn(
    async (slug: string, title: string, turns: readonly WorkspaceAnswer[]) => {
      const section = answerSectionOf(turns);
      setIsPicking(false);
      if (section === '' || !(await noteRepository.append(slug, section))) {
        return;
      }
      setOutcome({ slug, title, kind: 'appended' });
    },
  );

  return {
    outcome,
    save,
    isPicking,
    startAppend: () => setIsPicking(true),
    cancelAppend: () => setIsPicking(false),
    appendTo,
    clear: () => setOutcome(null),
  };
};
