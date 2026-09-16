import type { StoragePort } from '@/shared/lib/storage';
import {
  forgetAnswer,
  readAnswer,
  rememberAnswer,
  type AnswerMemory,
  type StoredAnswer,
} from '@/shared/lib/workspace/answer-memory';

/**
 * The names the workspace's agent has already thought of (`F-IA-005` US2,
 * `ADR-0174`).
 *
 * The section's own rules run for free — a word several recent documents keep
 * using that is not yet a tag (`model/emerging.ts`) — and the **agent's** answer
 * used to live in a `useState`: leaving the page threw it away, and coming back
 * asked the same question again. The answer is the expensive half (a reader
 * considering whether a word is really a subject, and what it would be called),
 * so it is written down here for the reason `ADR-0166` wrote the revisit pick
 * down: an answer somebody paid for is worth keeping, and a **judgement about
 * material is not the material** (`ADR-0002`).
 *
 * **One subject, `workspace`**: the question is "what am I writing about
 * lately", and there is exactly one answer to it per workspace. The window it
 * is about is the rules' (the last month of writing), which is why the answer
 * lasts the same thirty days: shorter would re-ask while the window it describes
 * is still the same window.
 */
export const THEMES_FILE = '.orgdown/themes.json';

/** How long a naming lasts, in days. */
export const THEME_MEMORY_DAYS = 30;

/** What the one question is *about*: the workspace itself. */
export const THEMES_SUBJECT = 'workspace';

/** One named theme, as the file keeps it. */
export interface StoredThemeRow {
  /** The counted word the agent was shown — its id in the candidate list. */
  readonly id: string;
  /** The name it would write, or `''` when it only explained why. */
  readonly name: string;
  /** Why it thinks the word is a subject, in its own words. */
  readonly why: string;
}

/** What the agent named, and when. */
export type StoredThemes = StoredAnswer<StoredThemeRow>;

/** Where these answers live, and what a row of one is. */
const THEMES: AnswerMemory<StoredThemeRow> = {
  file: THEMES_FILE,
  days: THEME_MEMORY_DAYS,
  readRow: (value) => {
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const { id, name, why } = value as {
      readonly id?: unknown;
      readonly name?: unknown;
      readonly why?: unknown;
    };
    const term = typeof id === 'string' ? id.trim() : '';
    const named = typeof name === 'string' ? name.trim() : '';
    /*
     * A row with no name is not a suggestion: the name is what the card's button
     * writes into the files, and a restored row without one could only be
     * drawn as the rules' own answer again.
     */
    return term === '' || named === ''
      ? null
      : { id: term, name: named, why: typeof why === 'string' ? why : '' };
  },
};

/**
 * Reads the last naming, if there is a usable one.
 *
 * @param storage - Workspace carrier.
 * @param options - The moment, for the retention rule.
 * @returns The answer, or `null`.
 */
export const readStoredThemes = async (
  storage: StoragePort,
  options: { readonly now: Date },
): Promise<StoredThemes | null> =>
  readAnswer(storage, THEMES_SUBJECT, THEMES, options);

/**
 * Remembers what was named.
 *
 * @param storage - Workspace carrier.
 * @param answer - When it was answered, by whom, and what was kept.
 * @param options - The moment, for pruning.
 */
export const rememberThemes = async (
  storage: StoragePort,
  answer: StoredThemes,
  options: { readonly now: Date },
): Promise<void> => rememberAnswer(storage, THEMES_SUBJECT, answer, THEMES, options);

/**
 * Forgets the naming, so the next visit asks again.
 *
 * @param storage - Workspace carrier.
 * @param options - The moment, for pruning.
 */
export const forgetThemes = async (
  storage: StoragePort,
  options: { readonly now: Date },
): Promise<void> => forgetAnswer(storage, THEMES_SUBJECT, THEMES, options);
