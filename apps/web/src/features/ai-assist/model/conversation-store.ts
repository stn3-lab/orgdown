/**
 * Where a conversation is kept (`F-IA-007`, ADR-0009).
 *
 * One JSON document per entry, under `.orgdown/ai/`. It sits beside the
 * workspace rather than inside it: the journal holds what the user wrote, and a
 * machine dialogue must never become part of that. Deleting this directory must
 * leave a working workspace, which is what makes the placement safe.
 */

import type { ConversationTurn } from '@/ai/types/conversationTypes';
import type { StoragePort } from '@/shared/lib/storage';

/** Directory holding conversations, beside the workspace configuration. */
export const CONVERSATION_DIRECTORY = '.orgdown/ai';

/** Everything a file name may contain, so an id can never escape the directory. */
const UNSAFE_FILE_NAME = /[^A-Za-z0-9_-]+/g;

/**
 * Turns an entry id into a safe file name.
 *
 * Identifiers are UUIDs today, but an imported or hand-edited file could carry
 * anything, and a path built from user data is exactly where traversal bugs
 * live.
 *
 * @param entryId - Entry identifier.
 * @returns A name that is safe as a single path segment.
 */
export const conversationFileName = (entryId: string): string => {
  const name = entryId.replace(UNSAFE_FILE_NAME, '-').replace(/^-+|-+$/g, '');
  return name === '' ? 'entry' : name;
};

/**
 * Builds a conversation's workspace path.
 * @param entryId - Entry identifier.
 * @returns The workspace-relative path.
 */
export const conversationPath = (entryId: string): string =>
  `${CONVERSATION_DIRECTORY}/${conversationFileName(entryId)}.json`;

/**
 * Parses a stored conversation.
 *
 * A corrupt or hand-edited file loses the transcript, not the workspace: the
 * same rule the settings file follows. Unknown fields and unusable turns are
 * dropped rather than rejected wholesale.
 *
 * @param text - File contents, or `null` when the file is absent.
 * @returns The turns that could be read.
 */
export const parseConversation = (text: string | null): readonly ConversationTurn[] => {
  if (text === null) {
    return [];
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }

  if (typeof raw !== 'object' || raw === null) {
    return [];
  }

  const turns = (raw as { readonly turns?: unknown }).turns;
  if (!Array.isArray(turns)) {
    return [];
  }

  const parsed: ConversationTurn[] = [];
  for (const turn of turns) {
    if (typeof turn !== 'object' || turn === null) {
      continue;
    }
    const { role, text: body, agent } = turn as {
      readonly role?: unknown;
      readonly text?: unknown;
      readonly agent?: unknown;
    };
    if ((role !== 'user' && role !== 'agent') || typeof body !== 'string') {
      continue;
    }
    parsed.push(
      typeof agent === 'string' ? { role, text: body, agent } : { role, text: body },
    );
  }

  return parsed;
};

/**
 * Reads an entry's conversation.
 * @param storage - Workspace carrier.
 * @param entryId - Entry identifier.
 * @returns The stored turns, oldest first.
 */
export const readConversation = async (
  storage: StoragePort,
  entryId: string,
): Promise<readonly ConversationTurn[]> =>
  parseConversation(await storage.readText(conversationPath(entryId)));

/**
 * Writes an entry's conversation.
 * @param storage - Workspace carrier.
 * @param entryId - Entry identifier.
 * @param turns - Turns to store, oldest first.
 */
export const writeConversation = async (
  storage: StoragePort,
  entryId: string,
  turns: readonly ConversationTurn[],
): Promise<void> => {
  const document = { version: 1, entryId, turns };
  await storage.writeText(conversationPath(entryId), `${JSON.stringify(document, null, 2)}\n`);
};

/**
 * Deletes an entry's conversation.
 *
 * Called when the entry itself is deleted: a transcript whose subject is gone
 * is litter, not history.
 *
 * @param storage - Workspace carrier.
 * @param entryId - Entry identifier.
 */
export const removeConversation = async (
  storage: StoragePort,
  entryId: string,
): Promise<void> => {
  await storage.remove(conversationPath(entryId));
};
