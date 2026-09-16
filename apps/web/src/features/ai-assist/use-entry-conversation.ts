import { useEffect, useRef, useState } from 'react';
import { useMemoizedFn } from 'ahooks';
import { conversationPrompt } from '@/ai/prompts/conversation-prompt';
import type { ConversationTurn } from '@/ai/types/conversationTypes';
import type { AgentAnswer } from '@/shared/api/agent-bridge';
import type { StoragePort } from '@/shared/lib/storage';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { readConversation, writeConversation } from './model/conversation-store';

/** A conversation about one entry, as the interface sees it (`F-IA-007`). */
export interface EntryConversation {
  /** Turns so far, oldest first. */
  readonly turns: readonly ConversationTurn[];
  /** Whether a request is in flight. */
  readonly isSending: boolean;
  /** Whether stored history has been read yet. */
  readonly isHistoryLoaded: boolean;
  /** Sends the next instruction. */
  readonly send: (instruction: string) => void;
  /** Replaces the entry with a version the user chose from the conversation. */
  readonly apply: (text: string) => void;
  /** Hides the conversation. */
  readonly close: () => void;
}

/** Options for {@link useEntryConversation}. */
export interface EntryConversationOptions {
  /** Entry under discussion, or `null` when no conversation is open. */
  readonly entry: JournalEntryRef | null;
  /** Workspace carrier, where the transcript is stored. */
  readonly storage: StoragePort;
  /** Runs a prompt through the user's local agent. */
  readonly run: (prompt: string) => Promise<AgentAnswer | null>;
  /** Writes a chosen version back to the entry. */
  readonly onApply: (ref: JournalEntryRef, content: string) => Promise<void>;
  /** Hides the conversation. */
  readonly onClose: () => void;
}

/**
 * Runs a conversation about one entry (`F-IA-007`).
 *
 * The transcript is replayed to the agent on every turn, because a local agent
 * is invoked per prompt and remembers nothing between calls — the memory is
 * OrgDown's, and it is stored beside the workspace rather than in it
 * (ADR-0009).
 *
 * @param options - Entry, storage, agent runner and callbacks.
 * @returns The conversation state and its actions.
 */
export const useEntryConversation = ({
  entry,
  storage,
  run,
  onApply,
  onClose,
}: EntryConversationOptions): EntryConversation => {
  const [turns, setTurns] = useState<readonly ConversationTurn[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);

  /*
   * Reads use the ref rather than the state so that two turns sent in quick
   * succession cannot build their prompts from the same stale transcript.
   */
  const turnsRef = useRef<readonly ConversationTurn[]>([]);
  const entryId = entry?.entry.id ?? null;

  useEffect(() => {
    if (entryId === null) {
      turnsRef.current = [];
      setTurns([]);
      setIsHistoryLoaded(false);
      return;
    }

    let cancelled = false;
    setIsHistoryLoaded(false);
    void readConversation(storage, entryId).then((stored) => {
      if (cancelled) {
        return;
      }
      turnsRef.current = stored;
      setTurns(stored);
      setIsHistoryLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, [entryId, storage]);

  const persist = useMemoizedFn(async (id: string, next: readonly ConversationTurn[]) => {
    turnsRef.current = next;
    setTurns(next);
    await writeConversation(storage, id, next);
  });

  const send = useMemoizedFn((instruction: string) => {
    const target = entry;
    const question = instruction.trim();
    if (target === null || question === '' || isSending) {
      return;
    }

    const id = target.entry.id;
    const transcript = turnsRef.current;
    setIsSending(true);

    void (async () => {
      try {
        await persist(id, [...transcript, { role: 'user', text: question }]);

        const answer = await run(
          conversationPrompt.build({
            content: target.entry.content,
            instruction: question,
            transcript,
          }),
        );
        if (answer === null) {
          // The page's notice already explains why; the question stays in the
          // transcript so the user can send it again.
          return;
        }

        const turn: ConversationTurn =
          answer.agent === ''
            ? { role: 'agent', text: answer.text }
            : { role: 'agent', text: answer.text, agent: answer.agent };
        await persist(id, [...turnsRef.current, turn]);
      } catch {
        /*
         * A storage failure must not wedge the conversation: the turn is
         * already on screen, and the next one rewrites the file.
         */
      } finally {
        setIsSending(false);
      }
    })();
  });

  const apply = useMemoizedFn((text: string) => {
    const target = entry;
    if (target === null || text.trim() === '') {
      return;
    }
    void onApply(target, text);
  });

  return {
    turns,
    isSending,
    isHistoryLoaded,
    send,
    apply,
    close: onClose,
  };
};
