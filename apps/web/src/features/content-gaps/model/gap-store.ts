import type { StoragePort } from '@/shared/lib/storage';
import {
  forgetAnswer,
  readAnswer,
  rememberAnswer,
  type AnswerMemory,
  type StoredAnswer,
} from '@/shared/lib/workspace/answer-memory';

/**
 * The judgements about what a note is missing (`F-IA-005` US3, `ADR-0174`).
 *
 * The comparison itself is free — a heading two sibling notes share and this one
 * does not (`model/content-gaps.ts`) — and the **agent's** half used to live in a
 * `useState`: leaving the note threw away which absences mattered *and* the
 * sentence it wrote for each, so coming back bought the same reading again. The
 * written-out topic is the expensive part: it is what the row's button puts into
 * the note (`ADR-0073`).
 *
 * Keyed by **the note** (`note:<slug>`), because the question is about one
 * document, and answered inside the same thirty days as every other judgement
 * here: what a note is missing changes as the note does.
 */
export const GAPS_FILE = '.orgdown/gaps.json';

/** How long a judgement lasts, in days. */
export const GAP_MEMORY_DAYS = 30;

/** The subject one note's judgement is kept under. */
export const gapSubject = (slug: string): string => `note:${slug}`;

/** One missing section, as the file keeps it. */
export interface StoredGapRow {
  /** The section title that is missing — the id in the candidate list. */
  readonly id: string;
  /** The topic the agent would write, which is what the row's button adds. */
  readonly topic: string;
  /** Why it matters, in the agent's words. */
  readonly why: string;
}

/** What the agent judged, and when. */
export type StoredGaps = StoredAnswer<StoredGapRow>;

/** Where these judgements live, and what a row of one is. */
const GAPS: AnswerMemory<StoredGapRow> = {
  file: GAPS_FILE,
  days: GAP_MEMORY_DAYS,
  readRow: (value) => {
    if (typeof value !== 'object' || value === null) {
      return null;
    }
    const { id, topic, why } = value as {
      readonly id?: unknown;
      readonly topic?: unknown;
      readonly why?: unknown;
    };
    const title = typeof id === 'string' ? id.trim() : '';
    const asked = typeof topic === 'string' ? topic.trim() : '';
    /*
     * A gap with nothing to write is not a suggestion: the topic is what the row
     * would put into the note, so a row without one could only be the rules'
     * answer again — which needs no remembering.
     */
    return title === '' || asked === ''
      ? null
      : { id: title, topic: asked, why: typeof why === 'string' ? why : '' };
  },
};

/**
 * Reads what was judged about one note.
 *
 * @param storage - Workspace carrier.
 * @param slug - The note's slug.
 * @param options - The moment, for the retention rule.
 * @returns The judgement, or `null`.
 */
export const readStoredGaps = async (
  storage: StoragePort,
  slug: string,
  options: { readonly now: Date },
): Promise<StoredGaps | null> => readAnswer(storage, gapSubject(slug), GAPS, options);

/**
 * Remembers what was judged about one note.
 *
 * @param storage - Workspace carrier.
 * @param slug - The note's slug.
 * @param answer - When it was answered, by whom, and what was kept.
 * @param options - The moment, for pruning.
 */
export const rememberGaps = async (
  storage: StoragePort,
  slug: string,
  answer: StoredGaps,
  options: { readonly now: Date },
): Promise<void> => rememberAnswer(storage, gapSubject(slug), answer, GAPS, options);

/**
 * Forgets one note's judgement, so the next visit asks again.
 *
 * @param storage - Workspace carrier.
 * @param slug - The note's slug.
 * @param options - The moment, for pruning.
 */
export const forgetGaps = async (
  storage: StoragePort,
  slug: string,
  options: { readonly now: Date },
): Promise<void> => forgetAnswer(storage, gapSubject(slug), GAPS, options);
