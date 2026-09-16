/**
 * The themes emerging in what somebody has been writing (`F-IA-005` US2).
 *
 * The user story is the best one in this file's neighbourhood: somebody keeps
 * writing about the same thing for a few weeks **without ever giving it a
 * name**, and asks the application to notice. What it must not do is guess: a
 * "theme" invented by a model and written into the workspace would be a label
 * the user never chose, on notes they never marked.
 *
 * So the half that can be counted is counted here, and it is arithmetic a
 * reader can check:
 *
 * * look at the documents written in the last {@link WINDOW_DAYS} days;
 * * take the words in them (`shared/lib/text/words.ts` — the same tokenizer the
 *   chat reduces questions with, so the two cannot disagree about what a word
 *   is);
 * * keep the words that appear in **several different documents** — a word
 *   written ten times in one entry is one person's afternoon, not a theme;
 * * leave out any word that is **already a tag** in the workspace: those have a
 *   name, which is the one thing this feature is looking for.
 *
 * What is left is a word and the entries that keep returning to it. Turning that
 * into a *name* is a reader's job, and that reader is the user's own agent
 * (`ADR-0071`). The rules say so out loud in the interface — 「你反复写到
 * 「间隔」，但还没有给它起名字」 — because a suggestion a user cannot account for
 * is noise.
 */

import { daysBetween } from '@/shared/lib/date/day-arithmetic';
import { proseOf, wordsIn } from '@/shared/lib/text/words';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';

/** A word the recent writing keeps returning to, and the documents that do it. */
export interface EmergingTheme {
  /** The word itself, as it was written. */
  readonly term: string;
  /** The documents that contain it, newest first. */
  readonly documents: readonly DocumentMaterial[];
  /** The most recent day among them. */
  readonly latest: string;
}

/**
 * How far back the rules look.
 *
 * A month: long enough that a theme is more than one sitting, short enough that
 * "what am I into lately" is a question about now.
 */
export const WINDOW_DAYS = 30;

/**
 * How many documents must mention a word before it is a theme.
 *
 * Three, and the number is doing real work: two documents sharing a word is a
 * coincidence, and a word that appears once per entry for a month is a habit.
 */
export const MIN_DOCUMENTS = 3;

/** How many themes are worth offering at once. Past a few, nothing is emerging. */
export const MAX_THEMES = 12;

/** Whether a document was written inside the window. */
const inWindow = (day: string, today: string): boolean => {
  if (day === '') {
    return false;
  }
  const age = daysBetween(day, today);
  // A document dated in the future is not "recent"; it is a clock we do not
  // understand, and counting it would let one bad date define a month.
  return age >= 0 && age < WINDOW_DAYS;
};

/**
 * The themes emerging in a window of writing.
 *
 * @param documents - Every document, with its text.
 * @param vocabulary - Tag names the workspace already uses, lowercase.
 * @param today - Local day, `YYYY-MM-DD`, passed in so this is testable.
 * @returns The themes, strongest first: most documents, then most recent.
 */
export const emergingThemes = (
  documents: readonly DocumentMaterial[],
  vocabulary: Iterable<string>,
  today: string,
): readonly EmergingTheme[] => {
  const named = new Set([...vocabulary].map((tag) => tag.toLowerCase()));
  const byTerm = new Map<string, DocumentMaterial[]>();

  for (const document of documents) {
    if (!inWindow(document.day, today)) {
      continue;
    }
    /*
     * The words the user *wrote*: markup, drawers, keywords and timestamps are
     * taken out first, or every document would share the same four drawer keys
     * and every note a link points at would look like a theme.
     */
    for (const term of wordsIn(proseOf(document.text))) {
      if (named.has(term.toLowerCase())) {
        continue;
      }
      const carrying = byTerm.get(term);
      if (carrying === undefined) {
        byTerm.set(term, [document]);
      } else {
        carrying.push(document);
      }
    }
  }

  const themes: EmergingTheme[] = [];
  for (const [term, carrying] of byTerm) {
    if (carrying.length < MIN_DOCUMENTS) {
      continue;
    }
    const members = [...carrying].sort((left, right) => right.day.localeCompare(left.day));
    themes.push({ term, documents: members, latest: members[0]?.day ?? '' });
  }

  return themes
    .sort(
      (left, right) =>
        right.documents.length - left.documents.length ||
        right.latest.localeCompare(left.latest) ||
        left.term.localeCompare(right.term),
    )
    .slice(0, MAX_THEMES);
};

/** How much writing to show on either side of a word. */
const AROUND = 60;

/**
 * The writing around the first mention of a word.
 *
 * A card's evidence has to contain the word it is a card about: showing a
 * document's *opening* under a word that appears in its middle asks the reader
 * to take the count on faith, which is the one thing this half of the feature
 * must never do. Markup is taken off first, because the word a reader is being
 * shown is a word of the writing (`proseOf`).
 *
 * @param term - The word the card is about.
 * @param text - The document's text, as the file holds it.
 * @param width - How much writing to keep on each side; defaults to 60 characters.
 * @returns One line, with an ellipsis where it was cut.
 */
export const excerptAround = (term: string, text: string, width = AROUND): string => {
  const prose = proseOf(text).replace(/\s+/gu, ' ').trim();
  const at = prose.indexOf(term);
  if (at === -1) {
    return prose.slice(0, width * 2);
  }
  const from = Math.max(0, at - width);
  const to = Math.min(prose.length, at + term.length + width);
  return `${from > 0 ? '…' : ''}${prose.slice(from, to)}${to < prose.length ? '…' : ''}`;
};
