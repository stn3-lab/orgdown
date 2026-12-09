import { useEffect, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';
import { useWorkspaceAnswer, type WorkspaceAnswer } from '@/features/ai-search/hooks/use-workspace-answer';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import { useWorkspaceRetrieval } from './use-workspace-retrieval';
import { useChatConversations, type ChatConversations } from './use-chat-conversations';

/** What the dock's composer can do with a question. */
export interface ChatAskState {
  /** The exchange so far, oldest first. */
  readonly turns: readonly WorkspaceAnswer[];
  /** Whether an answer is being produced right now. */
  readonly isAsking: boolean;
  /**
   * Asks, using the attached material or searching when there is none.
   * @param question - What the user typed.
   * @param attached - Material the context chips carry.
   */
  readonly ask: (
    question: string,
    attached: readonly WorkspaceAnswerSource[],
  ) => Promise<void>;
  /**
   * Asks a follow-up about the same material (`F-IA-003`).
   * @param question - What the user typed next.
   */
  readonly followUp: (question: string) => Promise<void>;
  /** Forgets the exchange. */
  readonly clear: () => void;
  /**
   * The conversations this workspace holds, and which one is open (`ADR-0040`).
   *
   * Surface-level state rather than a second hook: the panel and the home both
   * draw the conversation that `ask` is filling, so a second copy of it would be
   * a second answer to "which conversation am I looking at".
   */
  readonly conversations: ChatConversations;
}

/**
 * Answers questions from the dock (`F-IA-009`, `F-IA-003`).
 *
 * Two ways in, and the difference is visible to the user because the chips say
 * so: material **attached** to the conversation is what the agent is given, and
 * with nothing attached the question is **retrieved** the same way the search
 * box retrieves — entries and notes, ranked by the index, capped like every
 * other answer. What was sent comes back with the answer, so the sources listed
 * are the ones actually read (`ADR-0027`'s rule, applied here).
 *
 * @returns The exchange, and the two ways to add to it.
 */
export const useChatAsk = (): ChatAskState => {
  const ai = useAiAssist();
  const retrieve = useWorkspaceRetrieval();
  /*
   * A conversation that found its material may look again when a follow-up names
   * something (`ADR-0177`); one built on material the user attached does not,
   * because that material is what they asked about, and a word that happens to
   * appear somewhere else must not push it out of the prompt.
   */
  const answer = useWorkspaceAnswer(ai.run, { retrieve });
  const transcript = useChatConversations();
  /*
   * The two facts the save effect needs, read once: it must not depend on the
   * conversations object, which also changes when the list does.
   */
  const conversationId = transcript.currentId;
  const saveConversation = transcript.save;
  /** Which conversation has been put back on screen, so a switch restores once. */
  const [restoredId, setRestoredId] = useState<string | null>(null);

  /*
   * Reopening the window reopens the conversation (`ADR-0009`): the dock is
   * where the user left it, and an answer they can still read is the point of
   * asking. The journal's search box does not do this — an answer there belongs
   * to the query that found it.
   */
  useEffect(() => {
    if (transcript.stored === null || transcript.currentId === null) {
      return;
    }
    if (restoredId === transcript.currentId) {
      return;
    }
    answer.restore(transcript.stored);
    setRestoredId(transcript.currentId);
  }, [answer, restoredId, transcript.currentId, transcript.stored]);

  /*
   * Written after every change, and only for the conversation that was actually
   * read: saving before the read would erase it with an empty one, and saving
   * while another one is loading would copy these exchanges into that file.
   *
   * The dependencies are the two things this needs — which conversation is open,
   * and how to write it — and not the conversations object, which changes when a
   * list does: renaming one would otherwise trigger a save, and that save can
   * land after the rename and put the old name back.
   */
  useEffect(() => {
    if (restoredId === null || restoredId !== conversationId) {
      return;
    }
    void saveConversation(answer.turns);
  }, [restoredId, answer.turns, conversationId, saveConversation]);

  const ask = useMemoizedFn(
    async (question: string, attached: readonly WorkspaceAnswerSource[]) => {
      const text = question.trim();
      if (text === '') {
        return;
      }
      const sources = attached.length > 0 ? attached : await retrieve(text);
      /*
       * Appended, because this is a conversation (`ADR-0040`): another question
       * in it is another turn, and starting a fresh thread is what 「新对话」 is
       * for. A search box does the opposite — there, a new question is a new
       * answer, and the old one belongs to a query nobody is asking any more.
       */
      await answer.ask(text, sources, {
        extend: true,
        material: attached.length > 0 ? 'given' : 'found',
      });
    },
  );

  return {
    turns: answer.turns,
    isAsking: answer.isAsking,
    ask,
    followUp: answer.followUp,
    clear: answer.clear,
    conversations: transcript,
  };
};
