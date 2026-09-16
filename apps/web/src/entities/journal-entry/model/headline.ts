/**
 * An entry's headline: the first line of it that has something on it.
 *
 * The file writes an entry as a headline plus its body, and the headline is
 * whatever the first written line says — no marker, no `#+` keyword, just the
 * sentence somebody started with. Three surfaces need to name an entry by it
 * (the rail's preview, the review list, a saved view's order), and a rule this
 * small that lives in three places is a rule that will drift in one of them.
 *
 * @param content - The entry's captured text.
 * @returns The headline, or `''` for an entry with no text at all.
 */
export const entryHeadline = (content: string): string =>
  content.split('\n').find((line) => line.trim() !== '')?.trim() ?? '';
