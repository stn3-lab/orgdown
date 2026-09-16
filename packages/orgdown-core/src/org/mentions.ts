/**
 * Plain-text mentions of a phrase (`F-OE-009`).
 *
 * A link is a decision the user made; a mention is one they did not make yet.
 * "间隔重复" written in three entries and linked from none of them is the most
 * useful thing a second brain can point out, and finding it is a text question:
 * where does this phrase appear, and where is it *not* already a link.
 *
 * Nothing here knows about notes, ids or the graph — it answers about one block
 * of text, so the caller decides what a match means.
 */

/** Where a phrase was found: a line, and a range inside it. */
export interface PhraseOccurrence {
  /** Zero-based index of the line within the text it came from. */
  readonly lineIndex: number;
  /** Inclusive start of the phrase within the line. */
  readonly start: number;
  /** Exclusive end of the phrase within the line. */
  readonly end: number;
  /** The whole line, so a caller can show the match in context. */
  readonly line: string;
}

/** A range, without the line it came from. */
export type PhraseAt = Omit<PhraseOccurrence, 'line'>;

/**
 * Spans that are already a link: `[[target]]`, `[[target][label]]`, or a bare
 * reference. A phrase inside one of these is not an unlinked mention — it is
 * exactly what the user already did.
 */
const LINK_SPAN = /\[\[.*?\]\]|orgdown:\/\/[^\s\]]+/gi;

/** Escapes a phrase so it can be searched for literally. */
const escapeForRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether a character glues words together in a Latin word.
 *
 * Only ASCII letters and digits count. A Chinese title has no word boundaries
 * to respect, so requiring one on each side would find nothing at all; a Latin
 * title would otherwise match inside a longer word.
 */
const isWordCharacter = (character: string | undefined): boolean =>
  character !== undefined && /[A-Za-z0-9_]/.test(character);

/**
 * Finds every plain-text occurrence of a phrase.
 *
 * Matching is case-insensitive and literal. An occurrence is skipped when it
 * sits inside an existing link, or when it is glued to a Latin word — `notes`
 * inside `notesx` is somebody else's word, while a match next to Chinese text
 * is kept, because Chinese does not separate words with spaces.
 *
 * @param text - Text to search.
 * @param phrase - Phrase to look for; surrounding whitespace is ignored.
 * @returns Occurrences in document order, empty when there are none.
 */
export const findPhraseOccurrences = (text: string, phrase: string): readonly PhraseOccurrence[] => {
  const needle = phrase.trim();
  if (needle === '') {
    return [];
  }

  const pattern = new RegExp(escapeForRegExp(needle), 'gi');
  const occurrences: PhraseOccurrence[] = [];

  text.split('\n').forEach((line, lineIndex) => {
    const links = [...line.matchAll(LINK_SPAN)].map((match) => ({
      start: match.index,
      end: match.index + match[0].length,
    }));

    for (const match of line.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;

      if (isWordCharacter(line[start - 1]) || isWordCharacter(line[end])) {
        continue;
      }
      if (links.some((link) => start < link.end && end > link.start)) {
        continue;
      }

      occurrences.push({ lineIndex, start, end, line });
    }
  });

  return occurrences;
};

/**
 * Turns one occurrence into an Org link.
 *
 * The phrase is kept as the link's label, so the sentence reads exactly as the
 * user wrote it and only the markup around it changes. Everything outside the
 * range — the rest of the line, and every other line — is left byte for byte.
 *
 * @param text - Text the occurrence came from.
 * @param at - Where the phrase is.
 * @param reference - Reference URI to link to.
 * @returns The new text, unchanged when the range is not usable.
 */
export const linkPhraseAt = (text: string, at: PhraseAt, reference: string): string => {
  const lines = text.split('\n');
  const line = lines[at.lineIndex];
  if (line === undefined || at.start < 0 || at.start >= at.end || at.end > line.length) {
    return text;
  }

  const phrase = line.slice(at.start, at.end);
  lines[at.lineIndex] = `${line.slice(0, at.start)}[[${reference}][${phrase}]]${line.slice(at.end)}`;
  return lines.join('\n');
};
