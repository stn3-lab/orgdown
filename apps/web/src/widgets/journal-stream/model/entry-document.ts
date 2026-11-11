const HEADING_PREFIX = /^\*+[ \t]?/u;

/**
 * Restores the editable part of a journal entry as an Org document fragment.
 *
 * A journal entry is stored after its bucket heading's stars, while every
 * shared reading and editing surface expects the heading to be part of the
 * document. Adding that structural line here keeps the entry model unchanged
 * and lets both surfaces use the ordinary document grammar.
 *
 * @param content - The entry text without its bucket heading prefix.
 * @param headlineLevel - Org heading depth supplied by the bucket.
 * @returns A complete Org subtree beginning with the entry's heading.
 */
export const entryAsDocument = (content: string, headlineLevel: number): string => {
  const level = Math.max(1, Math.trunc(headlineLevel));
  return `${'*'.repeat(level)} ${content}`;
};

/**
 * Removes the display heading before a journal entry is written back.
 *
 * The heading belongs to the bucket's structure, not to the editable entry
 * content. A writer may reveal or alter that line through live preview, so the
 * conversion accepts any leading stars rather than depending on the exact
 * spelling the surface was given.
 *
 * @param document - An entry document, with or without its heading prefix.
 * @returns The entry content the journal stores.
 */
export const contentFromEntryDocument = (document: string): string =>
  document.replace(HEADING_PREFIX, '');
