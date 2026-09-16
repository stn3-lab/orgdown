import type { StoragePort } from '@/shared/lib/storage';
import {
  forgetAnswer,
  readAnswer,
  rememberAnswer,
  type AnswerMemory,
  type StoredAnswer,
} from '@/shared/lib/workspace/answer-memory';

/**
 * What an agent found for one document, kept beside the workspace
 * (`F-IA-005` US1, `ADR-0170`).
 *
 * The note page's 相关发现 answers "what else is about this, in other words" —
 * the question neither links nor titles can answer — and the answer used to live
 * in the page: leaving the note threw it away, and coming back spent the user's
 * agent on the same question again. It is written down here for the reason
 * `ADR-0166` wrote the revisit pick down: an answer somebody paid for is worth
 * keeping, and a **judgement about material is not the material**
 * (`ADR-0002`) — deleting this file loses no word the user wrote, only the
 * memory of what was suggested.
 *
 * Keyed by **subject** (`note:<slug>`), because the question is about one
 * document: two notes asked on the same afternoon are two answers.
 */
export const DISCOVERIES_FILE = '.orgdown/discoveries.json';

/**
 * How long a remembered answer lasts.
 *
 * The same thirty days as a tag suggestion and a revisit pick, for the same
 * reason: what is worth reading next to a note changes as the note does, and a
 * suggestion older than the thing it was about is advice about a different
 * workspace.
 */
export const DISCOVERY_MEMORY_DAYS = 30;

/** One document the agent kept, as the file holds it. */
export interface StoredDiscoveryRow {
  /** Namespaced document key, `note:<slug>` or `journal:<id>`. */
  readonly key: string;
  /** The agent's one-line reason. */
  readonly why: string;
}

/** One document's answer. */
export type StoredDiscovery = StoredAnswer<StoredDiscoveryRow>;

/**
 * Where these answers live, and what a row of one is.
 *
 * The envelope — dated, agent-named, pruned, tolerant — is
 * `shared/lib/workspace/answer-memory.ts`'s, because the same file shape holds
 * the emerging themes and the content gaps too (`ADR-0174`); only the row is
 * this question's own.
 */
const DISCOVERIES: AnswerMemory<StoredDiscoveryRow> = {
  file: DISCOVERIES_FILE,
  days: DISCOVERY_MEMORY_DAYS,
  readRow: (value) => {
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const { key, why } = value as { readonly key?: unknown; readonly why?: unknown };
    return typeof key === 'string' && key.trim() !== ''
      ? { key: key.trim(), why: typeof why === 'string' ? why : '' }
      : null;
  },
};

/**
 * Reads what was found for one subject.
 *
 * Tolerant, like every file of this kind: no file, a broken one, a record with
 * no readable date, or one older than the window all read as "nothing
 * remembered", which costs at most one more question.
 *
 * @param storage - Workspace carrier.
 * @param subject - The document the question was about, e.g. `note:间隔重复`.
 * @param options - The moment, for the retention rule.
 * @returns The answer, or `null`.
 */
export const readStoredDiscovery = async (
  storage: StoragePort,
  subject: string,
  options: { readonly now: Date },
): Promise<StoredDiscovery | null> => {
  return readAnswer(storage, subject, DISCOVERIES, options);
};

/**
 * Remembers what was found for one subject, and keeps the others.
 *
 * @param storage - Workspace carrier.
 * @param subject - The document the question was about.
 * @param answer - When it was answered, by whom, and what was kept.
 * @param options - The moment, for pruning.
 */
export const rememberDiscovery = async (
  storage: StoragePort,
  subject: string,
  answer: StoredDiscovery,
  options: { readonly now: Date },
): Promise<void> => {
  await rememberAnswer(storage, subject, answer, DISCOVERIES, options);
};

/**
 * Forgets one subject.
 *
 * What a user means by clearing the list: they are done with that answer, and
 * the next visit should ask again rather than restore it.
 *
 * @param storage - Workspace carrier.
 * @param subject - The document the question was about.
 * @param options - The moment, for pruning.
 */
export const forgetDiscovery = async (
  storage: StoragePort,
  subject: string,
  options: { readonly now: Date },
): Promise<void> => {
  await forgetAnswer(storage, subject, DISCOVERIES, options);
};
