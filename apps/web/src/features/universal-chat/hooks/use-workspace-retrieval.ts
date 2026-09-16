import { useMemoizedFn } from 'ahooks';
import { journalReference, noteReference } from '@orgdown/orgdown-core';
import {
  MAX_ANSWER_SOURCES,
  type WorkspaceAnswerSource,
} from '@/ai/prompts/workspace-answer-prompt';
import {
  useJournalRepository,
  useNoteRepository,
} from '@/app/providers/use-workspace-repositories';
import { searchTermsOf } from '@/shared/lib/text/search-terms';

/** Finds material in the workspace for a question or a draft (`F-IA-003`). */
export type WorkspaceRetrieval = (question: string) => Promise<WorkspaceAnswerSource[]>;

/**
 * Searches the workspace for material the chat may use (`F-IA-003`).
 *
 * The question is a sentence and the search matches a phrase, so the sentence is
 * reduced to terms first (`search-terms.ts`) — and the question as typed is
 * searched last, because sometimes the question *is* the phrase. Results from
 * each term are merged in that order: what the earlier, more specific term found
 * comes first.
 *
 * Shared by asking and drafting, because "what does this question find" is one
 * question whatever the answer will be used for.
 *
 * @returns A function that finds the documents to send.
 */
export const useWorkspaceRetrieval = (): WorkspaceRetrieval => {
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();

  return useMemoizedFn(async (question: string): Promise<WorkspaceAnswerSource[]> => {
    const terms = [...searchTermsOf(question), question];
    const found = new Map<string, WorkspaceAnswerSource>();

    for (const term of terms) {
      if (found.size >= MAX_ANSWER_SOURCES) {
        break;
      }

      const { entries, notes } = await repository.queryWorkspace(term, MAX_ANSWER_SOURCES);

      const noteSources = await Promise.all(
        notes.map(async (match) => {
          const full = await noteRepository.read(match.id);
          return {
            key: `note:${match.id}`,
            source: {
              reference: noteReference(match.id),
              label: match.title,
              day: '',
              text: full?.body ?? match.snippet,
            },
          };
        }),
      );

      for (const { key, source } of [
        ...noteSources,
        ...entries.map((ref) => ({
          key: `journal:${ref.entry.id}`,
          source: {
            reference: journalReference(ref.entry.id),
            label: ref.entry.content.split('\n')[0] ?? '',
            day: ref.entry.day,
            text: ref.entry.content,
          },
        })),
      ]) {
        if (!found.has(key)) {
          found.set(key, source);
        }
      }
    }

    return [...found.values()].slice(0, MAX_ANSWER_SOURCES);
  });
};
