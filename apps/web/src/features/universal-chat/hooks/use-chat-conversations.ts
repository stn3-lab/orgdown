/**
 * Named conversations (`F-IA-009`, `ADR-0009`, `ADR-0040`).
 *
 * The dock used to keep one conversation in one file, which quietly made "start a
 * new one" mean "throw the last one away". A conversation is now a file of its
 * own under `.orgdown/ai/chats/`, so the list is a listing of that folder, the
 * open one is remembered as a habit of the interface, and starting a second
 * conversation is an addition rather than a replacement.
 *
 * The old single file is read once, when there are no conversations yet, and
 * never written: the first exchange after upgrading writes `chats/chat.json`, and
 * the old file stays where it is rather than being deleted on the user's behalf.
 */

import { useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { useWorkspace } from '@/app/providers/workspace-context';
import type { WorkspaceAnswer } from '@/features/ai-search/hooks/use-workspace-answer';
import {
  CHAT_DIRECTORY,
  LEGACY_CHAT_TRANSCRIPT_PATH,
  chatFilePath,
  chatIdOfPath,
  nameForConversation,
  parseChatConversation,
  parseChatTranscript,
  serializeChatConversation,
  type ChatConversation,
} from '../model/chat-transcript';

/** One conversation, without its exchanges: what a list needs. */
export interface ConversationSummary {
  /** Id, which is the file name. */
  readonly id: string;
  /** What the user calls it. */
  readonly name: string;
  /** When it was last written, `ISO`, or empty when it has never been saved. */
  readonly updatedAt: string;
}

/** The conversations a workspace holds, and the one that is open. */
export interface ChatConversations {
  /** Every saved conversation, most recently written first. */
  readonly conversations: readonly ConversationSummary[];
  /** The one on screen, or `null` while that is still being decided. */
  readonly currentId: string | null;
  /**
   * Its exchanges, or `null` while they have not been read.
   *
   * `null` matters: writing an empty conversation before the stored one has been
   * read would erase it.
   */
  readonly stored: readonly WorkspaceAnswer[] | null;
  /** Opens one. */
  readonly open: (id: string) => void;
  /** Starts one that has never been written. */
  readonly create: () => void;
  /** Names one, which is a write to its file. */
  readonly rename: (id: string, name: string) => Promise<void>;
  /** Writes the exchanges of the open one. */
  readonly save: (turns: readonly WorkspaceAnswer[]) => Promise<void>;
}

/** The id the old single-file conversation is adopted under. */
const LEGACY_ID = 'chat';

/** A fresh id, or one borrowed from the clock when the platform has no UUIDs. */
const newChatId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `chat-${Date.now().toString(36)}`;

/** Reads every stored conversation, newest first, adopting the legacy file. */
const loadConversations = async (
  readText: (path: string) => Promise<string | null>,
  list: (directory?: string) => Promise<readonly string[]>,
): Promise<readonly ChatConversation[]> => {
  const paths = await list(CHAT_DIRECTORY).catch(() => []);
  const ids = paths.flatMap((path) => {
    const id = chatIdOfPath(path);
    return id === null ? [] : [id];
  });

  const conversations: ChatConversation[] = [];
  for (const id of ids) {
    const conversation = parseChatConversation(
      await readText(chatFilePath(id)).catch(() => null),
      id,
    );
    if (conversation !== null) {
      conversations.push(conversation);
    }
  }

  if (conversations.length > 0) {
    return sortByRecency(conversations);
  }

  /*
   * Nothing under `chats/` yet: the conversation this workspace had before is
   * the one to open, under the id it will be written back as.
   */
  const legacy = parseChatTranscript(
    await readText(LEGACY_CHAT_TRANSCRIPT_PATH).catch(() => null),
  );
  return legacy.length === 0
    ? []
    : [{ id: LEGACY_ID, name: nameForConversation(legacy), updatedAt: '', turns: legacy }];
};

/** Newest first; a conversation with no date sorts last, by name. */
const sortByRecency = (
  conversations: readonly ChatConversation[],
): readonly ChatConversation[] =>
  [...conversations].sort(
    (left, right) =>
      right.updatedAt.localeCompare(left.updatedAt) || left.name.localeCompare(right.name),
  );

/**
 * The workspace's conversations, and the one the dock is showing.
 *
 * @returns The list, the open one, and the ways to change either.
 */
export const useChatConversations = (): ChatConversations => {
  const { storage, settings, status, updateSettings } = useWorkspace();
  /** A conversation opened or created in this session, which may have no file. */
  const [sessionId, setSessionId] = useState<string | null>(null);
  /**
   * The id a workspace with no conversations writes its first one under.
   *
   * Made once per mount, so the first question has somewhere to go: without it
   * the very first exchange would have no conversation to be saved into, and the
   * dock would look like it had forgotten how to remember anything.
   */
  const [firstId] = useState(() => newChatId());

  const { data, mutate } = useRequest(
    async () =>
      status === 'resolving'
        ? undefined
        : loadConversations(
            (path) => storage.readText(path),
            (directory) => storage.list(directory),
          ),
    { refreshDeps: [storage, status] },
  );

  /* Memoised: it is a dependency of the returned object, which callers watch. */
  const conversations = useMemo(() => data ?? [], [data]);
  /*
   * The setting is the habit ("which conversation I had open"), the list is the
   * truth ("which ones exist"), and the session's fresh one wins over both: a
   * conversation that has not been written yet is still the one being written.
   */
  const remembered = settings.currentChatId ?? null;
  const currentId =
    sessionId ??
    (conversations.some((one) => one.id === remembered) ? remembered : null) ??
    conversations[0]?.id ??
    firstId;

  const stored = useMemo<readonly WorkspaceAnswer[] | null>(() => {
    if (data === undefined || currentId === null) {
      return null;
    }
    return conversations.find((one) => one.id === currentId)?.turns ?? [];
  }, [conversations, currentId, data]);

  const open = useMemoizedFn((id: string) => {
    setSessionId(id);
    void updateSettings({ currentChatId: id });
  });

  const create = useMemoizedFn(() => {
    const id = newChatId();
    setSessionId(id);
    void updateSettings({ currentChatId: id });
  });

  const save = useMemoizedFn(async (turns: readonly WorkspaceAnswer[]) => {
    if (currentId === null || turns.length === 0) {
      return;
    }
    const existing = conversations.find((one) => one.id === currentId);
    const conversation: ChatConversation = {
      id: currentId,
      // A name the user gave is theirs; a conversation that has never been named
      // borrows the first question, which is what a person would call it.
      name: existing?.name ?? nameForConversation(turns),
      updatedAt: new Date().toISOString(),
      turns,
    };

    await storage
      .writeText(chatFilePath(conversation.id), serializeChatConversation(conversation))
      .catch(() => undefined);

    // The list follows the write rather than a re-read: the file was just
    // written from this, and reading every conversation again on every exchange
    // would make typing cost more than it should.
    mutate((current) =>
      sortByRecency([
        conversation,
        ...(current ?? []).filter((one) => one.id !== conversation.id),
      ]),
    );
  });

  const rename = useMemoizedFn(async (id: string, name: string) => {
    const trimmed = name.trim();
    if (trimmed === '') {
      return;
    }
    const existing = conversations.find((one) => one.id === id);
    if (existing === undefined) {
      return;
    }
    const conversation: ChatConversation = { ...existing, name: trimmed };
    await storage
      .writeText(chatFilePath(id), serializeChatConversation(conversation))
      .catch(() => undefined);
    mutate((current) =>
      (current ?? []).map((one) => (one.id === id ? conversation : one)),
    );
  });

  /*
   * Memoised because the caller saves whenever the open conversation's turns
   * change: an object rebuilt on every render would make that effect run on every
   * render, which would be a write per render of the panel.
   */
  return useMemo(
    () => ({
      conversations: conversations.map(({ id, name, updatedAt }) => ({ id, name, updatedAt })),
      currentId,
      stored,
      open,
      create,
      rename,
      save,
    }),
    [conversations, currentId, stored, open, create, rename, save],
  );
};
