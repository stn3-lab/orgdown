/** Most suggestions worth showing at once. */
const DEFAULT_LIMIT = 5;

/**
 * Reads tag suggestions out of an agent's answer.
 *
 * An agent asked for JSON will usually produce JSON, and will sometimes wrap it
 * in a sentence or a code fence anyway. Every bracketed candidate is tried
 * until one parses, because failing the whole interaction over a stray backtick
 * costs the user the work for nothing.
 *
 * @param text - The agent's answer.
 * @param limit - Maximum suggestions; defaults to {@link DEFAULT_LIMIT}.
 * @returns Clean tag names, in the order given, deduplicated.
 */
export const parseSuggestedTags = (
  text: string,
  limit: number = DEFAULT_LIMIT,
): readonly string[] => {
  const candidates = text.match(/\[[\s\S]*?\]/g) ?? [];

  for (const candidate of candidates) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(candidate);
    } catch {
      continue;
    }
    if (!Array.isArray(parsed)) {
      continue;
    }
    /*
     * Only a list of strings looks like a tag answer. `[1]` parses as an array
     * too, and treating it as "no suggestions" would discard the real answer
     * that follows it in the same sentence.
     */
    if (!parsed.every((value) => typeof value === 'string')) {
      continue;
    }

    const tags: string[] = [];
    const seen = new Set<string>();
    for (const value of parsed) {
      const tag = value.trim().replace(/^#+/, '').replace(/\s+/g, '-');
      if (tag === '' || seen.has(tag)) {
        continue;
      }
      seen.add(tag);
      tags.push(tag);
      if (tags.length >= limit) {
        break;
      }
    }
    return tags;
  }

  return [];
};
