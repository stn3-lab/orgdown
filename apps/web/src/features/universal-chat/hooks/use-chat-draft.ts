import { useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';
import { draftNotePrompt } from '@/ai/prompts/draft-note-prompt';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { extractProposedRewrite, proseOfAnswer } from '@/features/ai-assist/model/proposed-rewrite';
import { noteTitleOf, withSources } from '@/shared/lib/org/note-sources';
import { useNoteRepository } from '@/app/providers/use-workspace-repositories';
import { useWorkspaceRetrieval } from './use-workspace-retrieval';

/** What a draft request ended in. */
export type DraftOutcome =
  /** An output was written; `slug` is where it went. */
  | {
      readonly kind: 'written';
      readonly slug: string;
      readonly title: string;
      /** How many documents it cites, so the panel can say what the trail is. */
      readonly sources: number;
    }
  /** The agent explained instead of writing, so nothing was created. */
  | { readonly kind: 'explained'; readonly text: string };

/** The chat's drafting verb: a new output from the user's own material. */
export interface ChatDraft {
  /** Whether a draft is being written right now. */
  readonly isDrafting: boolean;
  /** What the last request produced. */
  readonly outcome: DraftOutcome | null;
  /**
   * Asks for a draft.
   * @param instruction - What the output should be.
   * @param attached - Material the chips are carrying, if any.
   */
  readonly draft: (
    instruction: string,
    attached: readonly WorkspaceAnswerSource[],
  ) => Promise<void>;
  /** Forgets the last outcome. */
  readonly clear: () => void;
}

/**
 * Drafting an output from what the workspace holds (`F-IA-009` US-IA-009.4).
 *
 * The one verb that creates something new out of the user's material, so it is
 * a direct write (`ADR-0026`): the user asked for a draft, and a draft is a file
 * that starts as one (`ADR-0027`). What keeps it honest is the other rule — the
 * note is written **only** when the agent actually drafted something; an answer
 * that explains why it cannot is shown as it is, and no file appears.
 *
 * The material is the attached chips when there are any, and a search otherwise,
 * because "write me a summary of this week" has to find the week on its own.
 *
 * @returns The drafting state, what it produced, and the way to ask.
 */
export const useChatDraft = (): ChatDraft => {
  const ai = useAiAssist();
  const noteRepository = useNoteRepository();
  const retrieve = useWorkspaceRetrieval();
  const [isDrafting, setIsDrafting] = useState(false);
  const [outcome, setOutcome] = useState<DraftOutcome | null>(null);

  const draft = useMemoizedFn(
    async (instruction: string, attached: readonly WorkspaceAnswerSource[]) => {
      const text = instruction.trim();
      if (text === '') {
        return;
      }

      setIsDrafting(true);
      setOutcome(null);
      try {
        const sources = attached.length > 0 ? attached : await retrieve(text);
        const answer = await ai.run(draftNotePrompt.build({ instruction: text, sources }));
        if (answer === null) {
          return;
        }

        const body = extractProposedRewrite(answer.text)?.trim() ?? '';
        if (body === '') {
          setOutcome({ kind: 'explained', text: proseOfAnswer(answer.text) });
          return;
        }

        /*
         * The file is named after the request rather than after anything the
         * agent wrote: the user is the one who decides what this is, and they
         * can rename it in the note page like any other note.
         */
        /*
         * The sources are the program's to write (`ADR-0027`), from the material
         * that was actually sent: the attached chips when there were any, the
         * retrieved documents otherwise. Without this the one verb that turns
         * material into an output would be the one output nobody could trace.
         */
        const cited = sources.map((source) => ({
          reference: source.reference ?? null,
          label: source.day === '' ? source.label : `${source.label} · ${source.day}`,
        }));
        const note = await noteRepository.create({
          title: noteTitleOf(text),
          body: withSources(body, cited),
        });
        setOutcome({
          kind: 'written',
          slug: note.slug,
          title: note.title,
          sources: cited.length,
        });
      } finally {
        setIsDrafting(false);
      }
    },
  );

  return { isDrafting, outcome, draft, clear: () => setOutcome(null) };
};
