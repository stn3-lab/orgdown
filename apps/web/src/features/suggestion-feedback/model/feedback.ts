/**
 * What the user said about a suggestion (`F-IA-005` AC7/AC8, `ADR-0074`).
 *
 * The acceptance criteria ask for feedback both ways — "helpful", "not relevant"
 * — and for it to improve later suggestions. Half of that needs nothing stored:
 * **a suggestion the user acted on is already written into their own files**.
 * Citing an old note leaves a reference, filling a gap leaves a heading, naming
 * a theme leaves a tag. The positive verdict *is* the file, and asking the user
 * to press "helpful" as well would be bookkeeping for a fact we already have
 * (`ADR-0002`).
 *
 * "Not relevant" leaves no trace anywhere, which is why it needs one: without a
 * place to put it, every section in this feature would offer the same thing
 * again tomorrow, and the answer to "why is this here" would be "because nobody
 * can remember that you said no".
 *
 * A rejection is **one suggestion, in one place**: the surface that made it, the
 * document it was made about (when there is one — the two workspace-wide
 * sections have none), and the subject. That is what makes *不要在这种情境下推荐*
 * (AC26) answerable without inventing a taxonomy of situations.
 */

/** Which surface made a suggestion. */
export type SuggestionSurface =
  | 'discovery'
  | 'old-knowledge'
  | 'content-gaps'
  | 'revisit'
  | 'emerging-themes';

/** What one suggestion is judged by. */
export interface SuggestionKey {
  readonly surface: SuggestionSurface;
  /** The document the suggestion was about, or `''` for a workspace-wide list. */
  readonly target: string;
  /** The suggestion itself: a document key, a word, or a heading title. */
  readonly subject: string;
}

/** One rejection, as it is written down. */
export interface SuggestionRejection extends SuggestionKey {
  /** Local day it was said, `YYYY-MM-DD`. */
  readonly day: string;
}

/**
 * One key as a string, for set lookups.
 *
 * A separator no id or title contains: a document key is `note:` plus a slug, a
 * gap is a heading title, and a term is a word — none of them can carry a NUL
 * byte, so two different keys can never collide into one.
 *
 * @param key - The key.
 * @returns Its text form.
 */
export const suggestionKeyText = (key: SuggestionKey): string =>
  `${key.surface}\u0000${key.target}\u0000${key.subject}`;

/**
 * The keys the user has said no to.
 *
 * @param rejections - What was written down.
 * @returns The keys, as text.
 */
export const rejectedKeysOf = (rejections: readonly SuggestionKey[]): ReadonlySet<string> =>
  new Set(rejections.map((rejection) => suggestionKeyText(rejection)));

/**
 * A list without what the user has already said no to.
 *
 * Applied to the *candidates*, before anything is shown or asked: a suggestion
 * the user rejected must not reach the agent either, or every run would spend
 * its answer on it again.
 *
 * @param candidates - What a rule found.
 * @param keyOf - How each candidate is judged.
 * @param rejected - Keys already said no to.
 * @returns The candidates that survive.
 */
export const withoutRejected = <T>(
  candidates: readonly T[],
  keyOf: (candidate: T) => SuggestionKey,
  rejected: ReadonlySet<string>,
): readonly T[] =>
  candidates.filter((candidate) => !rejected.has(suggestionKeyText(keyOf(candidate))));

/** The surfaces a file may name, so a hand-edited one cannot invent a sixth. */
const SURFACES: readonly SuggestionSurface[] = [
  'discovery',
  'old-knowledge',
  'content-gaps',
  'revisit',
  'emerging-themes',
];

/**
 * Parses the stored rejections.
 *
 * A corrupt or hand-edited file loses the verdicts, not the workspace: the same
 * rule `.orgdown/ai/` already follows (`ADR-0009`). Unknown fields and unusable
 * rows are dropped rather than rejecting the whole file.
 *
 * @param text - File contents, or `null` when the file is absent.
 * @returns The rejections that could be read.
 */
export const parseRejections = (text: string | null): readonly SuggestionRejection[] => {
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

  const rows = (raw as { readonly rejected?: unknown }).rejected;
  if (!Array.isArray(rows)) {
    return [];
  }

  const parsed: SuggestionRejection[] = [];
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) {
      continue;
    }
    const { surface, target, subject, day } = row as {
      readonly surface?: unknown;
      readonly target?: unknown;
      readonly subject?: unknown;
      readonly day?: unknown;
    };
    if (
      typeof surface !== 'string' ||
      !SURFACES.includes(surface as SuggestionSurface) ||
      typeof target !== 'string' ||
      typeof subject !== 'string' ||
      subject === ''
    ) {
      continue;
    }
    parsed.push({
      surface: surface as SuggestionSurface,
      target,
      subject,
      day: typeof day === 'string' ? day : '',
    });
  }

  return parsed;
};
