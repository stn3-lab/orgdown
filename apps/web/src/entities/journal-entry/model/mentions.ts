/**
 * Unlinked mentions (`F-OE-009`).
 *
 * The link graph answers "what points here". This answers the question next to
 * it, which is usually the more interesting one: what *talks* about this
 * without pointing at it.
 *
 * It lives beside the repository rather than in `@orgdown/orgdown-index`
 * because finding a phrase in Org text is parsing, and that package is
 * deliberately a set of pure views over facts its caller has already derived —
 * it does not depend on the parser at all.
 */

import { findPhraseOccurrences, linkPhraseAt } from '@orgdown/orgdown-core';

/** A document to look through. */
export interface MentionDocument {
  /** Stable identifier, namespaced by the caller. */
  readonly id: string;
  /** Whether it came from the journal or the notes. */
  readonly kind: 'journal' | 'note';
  /** What to call it when showing the match. */
  readonly label: string;
  /** The text to search — a note's body, an entry's content. */
  readonly text: string;
}

/** One document that mentions the phrase, and where. */
export interface Mention {
  /** Identifier of the mentioning document. */
  readonly id: string;
  /** Which family it belongs to. */
  readonly kind: 'journal' | 'note';
  /** Its label, for display. */
  readonly label: string;
  /** Zero-based line the phrase was found on, within that document. */
  readonly lineIndex: number;
  /** Inclusive start of the phrase within the line. */
  readonly start: number;
  /** Exclusive end of the phrase within the line. */
  readonly end: number;
  /** The whole line, so the match can be shown in context. */
  readonly line: string;
}

/**
 * A phrase shorter than this is not worth searching a workspace for.
 *
 * One character matches everywhere in Chinese text, and a two-letter title
 * matches inside longer words — the noise would bury the few real mentions.
 */
const MINIMUM_PHRASE = 2;

/**
 * Finds the documents that mention a phrase in plain text.
 *
 * One row per document, at its first match: a document that says the same thing
 * five times is still one document, exactly as a repeated link is still one
 * backlink.
 *
 * Whether a document *already links* to the target is not decided here — that
 * is the link graph's business, and the caller holds both views.
 *
 * @param documents - Workspace documents to search.
 * @param phrase - Phrase to look for, usually a note's title.
 * @returns Mentions in document order.
 */
export const findMentions = (
  documents: readonly MentionDocument[],
  phrase: string,
): readonly Mention[] => {
  if (phrase.trim().length < MINIMUM_PHRASE) {
    return [];
  }

  const mentions: Mention[] = [];

  for (const document of documents) {
    const [first] = findPhraseOccurrences(document.text, phrase);
    if (first === undefined) {
      continue;
    }

    mentions.push({
      id: document.id,
      kind: document.kind,
      label: document.label,
      lineIndex: first.lineIndex,
      start: first.start,
      end: first.end,
      line: first.line,
    });
  }

  return mentions;
};

/**
 * Turns one mention into a link, if it is still there.
 *
 * The range comes from a snapshot, and the file may have moved on since — the
 * user could have edited the entry, or deleted the sentence. Splicing a link
 * into a stale range would rewrite text nobody asked about, so the characters
 * at that range are checked first and the answer is "no" rather than "maybe".
 *
 * @param content - Current text of the document.
 * @param mention - Mention to link, as the snapshot reported it.
 * @param reference - Reference URI to link to.
 * @returns The new text, or `null` when the mention is no longer there.
 */
export const linkMentionIn = (
  content: string,
  mention: Mention,
  reference: string,
): string | null => {
  const { lineIndex, start, end } = mention;
  const phrase = mention.line.slice(start, end);
  const line = content.split('\n')[lineIndex];

  if (phrase === '' || line === undefined || line.slice(start, end) !== phrase) {
    return null;
  }

  return linkPhraseAt(content, { lineIndex, start, end }, reference);
};
