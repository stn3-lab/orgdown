// What an agent suggested, after the program has checked it.
//
// The agent's answer is **data**, not an instruction (`ADR-0008`, `ADR-0036`): a
// suggestion names records that were actually sent, and nothing else it says can
// make anything happen. Parsing is therefore a filter as much as a reader — a
// group that names a record the page never sent, or that holds a single record,
// is dropped rather than shown, because a suggestion the user cannot act on is
// worse than no suggestion.

/** One group an agent proposed. */
export interface ProposedGroup {
  /** The records it would bring together, in the order the agent named them. */
  readonly ids: readonly string[];
  /** What the note would be called. */
  readonly title: string;
  /** Why the agent thinks they are one thing. */
  readonly reason: string;
}

/** The most groups kept; past this, a review is a reading list. */
export const MAX_PROPOSED_GROUPS = 5;

/** Longest title and reason kept, so one field cannot fill the page. */
const TITLE_LIMIT = 80;
const REASON_LIMIT = 200;

/** The first JSON object in an answer: fenced, bare, or surrounded by prose. */
const firstObject = (text: string): string | null => {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced?.[1] ?? text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  return start === -1 || end <= start ? null : body.slice(start, end + 1);
};

/** One entry of the answer, as far as it can be trusted. */
const toGroup = (value: unknown, known: ReadonlySet<string>): ProposedGroup | null => {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const record = value as { readonly ids?: unknown; readonly title?: unknown; readonly reason?: unknown };
  if (!Array.isArray(record.ids)) {
    return null;
  }

  const ids = [...new Set(record.ids.filter((id): id is string => typeof id === 'string'))].filter(
    (id) => known.has(id),
  );
  // One record is not a group: there is nothing to bring together, and the user
  // could have promoted it from the row itself.
  if (ids.length < 2) {
    return null;
  }

  const title = typeof record.title === 'string' ? record.title.trim().slice(0, TITLE_LIMIT) : '';
  const reason = typeof record.reason === 'string' ? record.reason.trim().slice(0, REASON_LIMIT) : '';
  return { ids, title: title === '' ? '未命名的一组' : title, reason };
};

/**
 * Reads the groups an agent proposed.
 *
 * @param answer - What the agent answered.
 * @param knownIds - The records that were actually sent.
 * @returns The groups that can be acted on, in the agent's order.
 */
export const parseProposedGroups = (
  answer: string,
  knownIds: Iterable<string>,
): readonly ProposedGroup[] => {
  const json = firstObject(answer);
  if (json === null) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    // An answer that is not the JSON it was asked for is an answer that proposed
    // nothing; showing half of it would be inventing a suggestion.
    return [];
  }

  const groups = (parsed as { readonly groups?: unknown }).groups;
  if (!Array.isArray(groups)) {
    return [];
  }

  const known = new Set(knownIds);
  return groups
    .map((group) => toGroup(group, known))
    .filter((group): group is ProposedGroup => group !== null)
    .slice(0, MAX_PROPOSED_GROUPS);
};
