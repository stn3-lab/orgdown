import { FIELD_VALUES, QUERY_FIELDS, type QueryField } from './query.ts';

/**
 * What the search box offers while the user is typing (`F-IA-003` AC5).
 *
 * The query language is the feature (`F-OE-014`) and a feature nobody can
 * discover is one nobody has: the placeholder says `tag:` exists, and this says
 * which fields there are and what they accept. Suggestions are built from the
 * same tables the engine evaluates with — `QUERY_FIELDS` and `FIELD_VALUES` —
 * so a suggestion cannot name something the engine would not understand.
 */

/** One thing the box can offer. */
export interface QuerySuggestion {
  /** What kind of thing this is, for the row's own presentation. */
  readonly kind: 'field' | 'value' | 'tag';
  /** What the row says. */
  readonly label: string;
  /** What replaces the token being typed. */
  readonly insert: string;
}

/** What the suggester knows about the workspace. */
export interface SuggestionContext {
  /** The tag vocabulary, most used first, written the way the journal writes it. */
  readonly tags: readonly string[];
  /** Local day, `YYYY-MM-DD`, so the date fields can offer today. */
  readonly today?: string;
}

/** Longest list worth reading while typing. */
const LIMIT = 8;

/**
 * The token the caret is in.
 *
 * Exported because a caller that wants to *replace* what was typed has to know
 * where it starts and ends, and a second rule for that would sooner or later
 * replace a different piece of text than the one the suggestion was about.
 *
 * A query is whitespace-separated, so the token is what lies between two spaces
 * — or between a parenthesis and a space, because `(tag:work or …)` is one
 * query and the parenthesis is punctuation rather than part of the word.
 *
 * @param input - What is in the box.
 * @param caret - Where the caret is.
 * @returns The token's bounds, and the token.
 */
export const queryTokenAt = (
  input: string,
  caret: number,
): { readonly from: number; readonly to: number; readonly text: string } => {
  const isBreak = (character: string | undefined): boolean =>
    character === undefined || /\s|[()]/u.test(character);

  let from = Math.min(caret, input.length);
  while (from > 0 && !isBreak(input[from - 1])) {
    from -= 1;
  }
  let to = Math.min(caret, input.length);
  while (to < input.length && !isBreak(input[to])) {
    to += 1;
  }

  return { from, to, text: input.slice(from, to) };
};

/**
 * Offers what could come next in a query.
 *
 * @param input - What is in the box.
 * @param caret - Where the caret is.
 * @param context - The workspace's vocabulary, and today's day.
 * @returns At most a handful of suggestions, best first.
 */
export const suggestQuery = (
  input: string,
  caret: number,
  context: SuggestionContext,
): readonly QuerySuggestion[] => {
  const { text } = queryTokenAt(input, caret);
  // A negation is part of the token and stays part of the replacement.
  const negated = text.startsWith('-');
  const body = negated ? text.slice(1) : text;
  const colon = body.indexOf(':');

  if (colon === -1) {
    /*
     * A field being typed. An empty token suggests nothing: the box already
     * lists the tag vocabulary when it is empty, and a dropdown over an empty
     * box would be a second answer to the same question.
     */
    const prefix = body.toLowerCase();
    if (prefix === '') {
      return [];
    }
    return QUERY_FIELDS.filter((field) => field.startsWith(prefix)).map((field) => ({
      kind: 'field' as const,
      label: `${field}:`,
      insert: `${negated ? '-' : ''}${field}:`,
    }));
  }

  const field = body.slice(0, colon).toLowerCase() as QueryField;
  if (!QUERY_FIELDS.includes(field)) {
    return [];
  }

  const typed = body.slice(colon + 1);
  const head = `${negated ? '-' : ''}${field}:`;

  if (field === 'tag' || field === 'cluster') {
    /*
     * The workspace's own vocabulary, matched anywhere in the name: someone who
     * remembers `技术` should find `读书/技术`, and the list is ordered by use
     * so the tag they mean is usually first.
     *
     * `cluster:` offers the same list, because a cluster **is** one of those
     * names (`ADR-0126`) — a cluster field that offered nothing would be a field
     * nobody could fill in without reading the ADR.
     */
    return context.tags
      .filter((tag) => tag.toLowerCase().includes(typed.toLowerCase()))
      .slice(0, LIMIT)
      .map((tag) => ({ kind: 'tag' as const, label: `${head}${tag}`, insert: `${head}${tag}` }));
  }

  if ((field === 'after' || field === 'before') && context.today !== undefined) {
    // The one date people actually mean when they start typing a date filter.
    return [{ kind: 'value', label: `${head}${context.today}`, insert: `${head}${context.today}` }];
  }

  const values = FIELD_VALUES[field] ?? [];
  return values
    .filter((value) => value.startsWith(typed.toLowerCase()))
    .slice(0, LIMIT)
    .map((value) => ({
      kind: 'value' as const,
      label: `${head}${value}`,
      insert: `${head}${value}`,
    }));
};
