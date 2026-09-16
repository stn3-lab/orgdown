import { FIELD_VALUES, parseQuery } from '@orgdown/orgdown-index';

/** The word an agent answers with when the sentence is not a search at all. */
const REFUSAL = '无法';

/** A day, as a filter value has to write it. */
const DAY = /^\d{4}-\d{2}-\d{2}$/u;

/**
 * The query an agent's answer can be trusted to be (`F-IA-003` AC2).
 *
 * The agent writes the application's own filter syntax, and this decides whether
 * what came back is **a query this application understands** — not whether it is
 * a good translation. Two things are checked:
 *
 * * it parses into at least one **filter** (`parseQuery` never fails: a typo it
 *   cannot read comes back as a plain phrase, which is exactly the case that has
 *   to be turned down rather than run);
 * * every filter names a value the field accepts, where the field has a closed
 *   set, and a date filter is a date. `todo:whatever` would run and quietly match
 *   nothing, which reads as "no results" rather than as "we did not understand
 *   you".
 *
 * The answer is *shown to the user before it runs*, so this is the last line of
 * defence rather than the only one.
 *
 * @param answer - The agent's answer.
 * @returns The query to offer, or `null` when there is nothing trustworthy.
 */
export const querySuggestionFrom = (answer: string): string | null => {
  const line = answer
    .split('\n')
    .map((text) => text.trim().replace(/^`+|`+$/gu, ''))
    .find((text) => text !== '');

  if (line === undefined || line === REFUSAL || line.startsWith(REFUSAL)) {
    return null;
  }

  const parsed = parseQuery(line);
  if (parsed.filters.length === 0) {
    return null;
  }

  for (const filter of parsed.filters) {
    const allowed = FIELD_VALUES[filter.field];
    if (allowed !== undefined && !allowed.includes(filter.value)) {
      return null;
    }
    if ((filter.field === 'after' || filter.field === 'before') && !DAY.test(filter.value)) {
      return null;
    }
  }

  return line;
};
