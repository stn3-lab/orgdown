/**
 * Where the chat's conversation is kept (`F-IA-009`, `ADR-0009`).
 *
 * One JSON document under `.orgdown/ai/`, beside the workspace rather than
 * inside it: the notes hold what the user wrote, and a machine dialogue must
 * never become part of that. Deleting the directory leaves a working workspace —
 * the conversation is the only thing lost, which is what makes the placement
 * safe.
 *
 * A conversation that only lived while the panel was open was the last thing
 * `F-IA-009` was missing: asking something, closing the window and coming back
 * should not lose the answer, or the sources it was built from.
 */

import type { WorkspaceAnswer } from '@/features/ai-search/hooks/use-workspace-answer';
import type { WorkspaceAnswerSource } from '@/ai/prompts/workspace-answer-prompt';

/**
 * Where conversations live: one file each (`ADR-0040`).
 *
 * The dock used to keep one conversation in one file, which made "start a new
 * one" mean "throw the last one away" — a promise nobody made and everybody would
 * eventually trip over. A conversation is now a file of its own under a
 * directory, so starting a second one is an addition rather than a replacement,
 * and the list of them is a listing of the folder rather than an index somebody
 * has to keep in step.
 */
export const CHAT_DIRECTORY = '.orgdown/ai/chats';

/**
 * The single file conversations used to live in.
 *
 * Read once, when there are no conversations yet, and never written again: the
 * old file stays where it is rather than being deleted on the user's behalf, and
 * once anything has been saved under `chats/` it is not read again either.
 */
export const LEGACY_CHAT_TRANSCRIPT_PATH = '.orgdown/ai/chat.json';

/** What an unnamed conversation is called until something names it. */
export const NEW_CONVERSATION_NAME = '新对话';

/** How much of a first question becomes a name. */
const NAME_LIMIT = 40;

/** Where one conversation lives. */
export const chatFilePath = (id: string): string => `${CHAT_DIRECTORY}/${id}.json`;

/**
 * The id inside a conversation path.
 * @param path - Workspace-relative path.
 * @returns The id, or `null` when the path is not a conversation.
 */
export const chatIdOfPath = (path: string): string | null => {
  const match = new RegExp(`^${CHAT_DIRECTORY}/([^/]+)\\.json$`).exec(path);
  return match === null ? null : (match[1] as string);
};

/**
 * What a conversation is called when nobody has named it.
 *
 * The first question, because that is what the user would have called it: a list
 * of "新对话 / 新对话 / 新对话" is a list nobody can choose from.
 *
 * @param turns - The exchanges, oldest first.
 * @param fallback - Name to use when there is nothing to borrow one from.
 * @returns One line.
 */
export const nameForConversation = (
  turns: readonly WorkspaceAnswer[],
  fallback: string = NEW_CONVERSATION_NAME,
): string => {
  const question = (turns[0]?.question ?? '').replace(/\s+/g, ' ').trim();
  if (question === '') {
    return fallback;
  }
  return question.length <= NAME_LIMIT ? question : `${question.slice(0, NAME_LIMIT - 1)}…`;
};

/** Reads one source, dropping anything malformed rather than the whole file. */
const sourceOf = (raw: unknown): WorkspaceAnswerSource | null => {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as {
    readonly reference?: unknown;
    readonly label?: unknown;
    readonly day?: unknown;
    readonly text?: unknown;
  };
  if (typeof record.label !== 'string' || typeof record.text !== 'string') {
    return null;
  }

  return {
    ...(typeof record.reference === 'string' && record.reference !== ''
      ? { reference: record.reference }
      : {}),
    label: record.label,
    day: typeof record.day === 'string' ? record.day : '',
    text: record.text,
  };
};

/** Reads one exchange, or `null` when it is not one. */
const turnOf = (raw: unknown): WorkspaceAnswer | null => {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const record = raw as {
    readonly title?: unknown;
    readonly noteTitle?: unknown;
    readonly question?: unknown;
    readonly text?: unknown;
    readonly sources?: unknown;
  };
  if (typeof record.text !== 'string' || record.text.trim() === '') {
    return null;
  }

  const question = typeof record.question === 'string' ? record.question : '';
  return {
    title: typeof record.title === 'string' && record.title !== '' ? record.title : `问：${question}`,
    noteTitle:
      typeof record.noteTitle === 'string' && record.noteTitle !== '' ? record.noteTitle : question,
    question,
    text: record.text,
    sources: (Array.isArray(record.sources) ? record.sources : [])
      .map(sourceOf)
      .filter((source): source is WorkspaceAnswerSource => source !== null),
  };
};

/**
 * Reads a stored conversation.
 *
 * A corrupt or hand-edited file loses the conversation, not the workspace — the
 * same rule the settings file follows. A turn that cannot be read is dropped
 * rather than taking the rest of the file with it.
 *
 * @param text - File contents, or `null` when the file is absent.
 * @returns The exchanges that could be read, oldest first.
 */
export const parseChatTranscript = (text: string | null): readonly WorkspaceAnswer[] => {
  if (text === null) {
    return [];
  }

  return turnsOf(text);
};

/** The exchanges inside a parsed document, with anything unreadable dropped. */
const turnsOf = (text: string): readonly WorkspaceAnswer[] => {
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

  return turns.map(turnOf).filter((turn): turn is WorkspaceAnswer => turn !== null);
};

/** One stored conversation. */
export interface ChatConversation {
  /** Id, which is the file name and never changes. */
  readonly id: string;
  /** What the user calls it. */
  readonly name: string;
  /** When it was last written, `ISO`; empty when the file cannot say. */
  readonly updatedAt: string;
  /** The exchanges, oldest first. */
  readonly turns: readonly WorkspaceAnswer[];
}

/**
 * Reads one stored conversation.
 *
 * The id comes from the path rather than from the file, because the path is what
 * the listing found: a file whose insides disagree with its name is a file that
 * has been edited by hand, and the name is the one the user sees.
 *
 * @param text - File contents, or `null` when the file is absent.
 * @param id - Id the path carries.
 * @returns The conversation, or `null` when there is nothing readable in it.
 */
export const parseChatConversation = (
  text: string | null,
  id: string,
): ChatConversation | null => {
  if (text === null) {
    return null;
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  /*
   * A plain object with exchanges in it, or nothing. An array parses as an
   * object too, and would otherwise become an empty conversation that looks real.
   */
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  if (!Array.isArray((raw as { readonly turns?: unknown }).turns)) {
    return null;
  }

  const record = raw as { readonly name?: unknown; readonly updatedAt?: unknown };
  const turns = turnsOf(text);
  return {
    id,
    name:
      typeof record.name === 'string' && record.name.trim() !== ''
        ? record.name.trim()
        : nameForConversation(turns),
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
    turns,
  };
};

/**
 * Renders a conversation for storage.
 *
 * Only what would be shown again: the name, when it was last written, and the
 * exchanges — each with the documents its answer was built from, because an
 * answer without them is a claim nobody can check later.
 *
 * @param conversation - The conversation to write.
 * @returns File contents, terminated by a newline.
 */
export const serializeChatConversation = (conversation: ChatConversation): string =>
  `${JSON.stringify(
    {
      version: 1,
      id: conversation.id,
      name: conversation.name,
      updatedAt: conversation.updatedAt,
      turns: conversation.turns,
    },
    null,
    2,
  )}\n`;
