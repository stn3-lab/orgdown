/**
 * Reading an answer that may only name what was sent.
 *
 * Every place this product asks a model to *choose* among material the program
 * found — which of these belong together, which of these are related, which of
 * these are worth going back to — asks for one narrow envelope:
 *
 * ```json
 * {"<key>": [{"id": "…", "why": "…"}]}
 * ```

 * The rules for reading it are the same everywhere, and they are the reason a
 * model can be handed somebody's notebook at all (`ADR-0008`, `ADR-0036`):
 *
 * * an id that was **not sent** is dropped, so a suggestion the user cannot act
 *   on never becomes a row pointing at nothing;
 * * one id is kept once, in the order the agent named it;
 * * a reason is trimmed to one line, and a missing reason is an empty one rather
 *   than a rejection — the choice is the part that has to be usable;
 * * prose, JSON of the wrong shape, or an empty answer proposes **nothing**,
 *   which is an honest answer and a common one.
 *
 * Each caller keeps its own key and its own cap, because those are the contract
 * it wrote down in its prompt; the reading of the answer is not the caller's to
 * vary.
 */

/** One thing an agent picked, as the interface can use it. */
export interface IdAnswerEntry {
  /** An id the program sent, guaranteed to be one of them. */
  readonly id: string;
  /** Why, in the agent's words, trimmed to a line; `''` when it gave none. */
  readonly why: string;
  /**
   * Whatever else the caller's prompt asked for, by name.
   *
   * A prompt that asks for one more string — a suggested *name* for the thing it
   * picked, say — still goes through this reading, so the id filter, the caps
   * and the trimming are the same everywhere. A field that is missing or is not
   * a string is an empty one.
   */
  readonly extra: Readonly<Record<string, string>>;
}

/** What one caller's answer looks like. */
export interface IdAnswerOptions {
  /** The array's own name, e.g. `related` or `picks`. */
  readonly key: string;
  /** The ids the program actually sent. */
  readonly knownIds: Iterable<string>;
  /** Most entries to keep. */
  readonly limit: number;
  /** Longest reason kept, so one field cannot fill a panel. */
  readonly whyLimit?: number;
  /** Other string fields to read off each entry, by the names the prompt used. */
  readonly fields?: readonly string[];
}

/** Longest reason kept when a caller does not say. */
export const DEFAULT_WHY_LIMIT = 160;

/**
 * The first JSON object in an answer: fenced, bare, or surrounded by prose.
 *
 * A model that explains itself first has not broken the contract as long as the
 * object is there — which is why this looks for braces rather than requiring the
 * whole answer to parse.
 *
 * @param text - The answer.
 * @returns The object's text, or `null` when there is none.
 */
const firstObject = (text: string): string | null => {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fenced?.[1] ?? text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  return start === -1 || end <= start ? null : body.slice(start, end + 1);
};

/**
 * Reads the entries an agent chose.
 *
 * @param answer - What the agent answered.
 * @param options - The array's name, what was sent, and the caps.
 * @returns The entries that can be acted on, in the agent's order.
 */
export const readIdAnswer = (
  answer: string,
  options: IdAnswerOptions,
): readonly IdAnswerEntry[] => {
  const json = firstObject(answer);
  if (json === null) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    // An answer that is not the JSON it was asked for proposes nothing, which
    // is an honest thing for it to do.
    return [];
  }

  const known = new Set(options.knownIds);
  const entries = (parsed as Readonly<Record<string, unknown>>)[options.key];
  if (!Array.isArray(entries)) {
    return [];
  }

  const whyLimit = options.whyLimit ?? DEFAULT_WHY_LIMIT;
  const kept: IdAnswerEntry[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const record = entry as { readonly id?: unknown; readonly why?: unknown };
    if (typeof record.id !== 'string' || !known.has(record.id) || seen.has(record.id)) {
      continue;
    }
    const read = (field: string): string => {
      const value = (record as Readonly<Record<string, unknown>>)[field];
      return typeof value === 'string' ? value.trim().slice(0, whyLimit) : '';
    };
    kept.push({
      id: record.id,
      why: read('why'),
      extra: Object.fromEntries((options.fields ?? []).map((field) => [field, read(field)])),
    });
    seen.add(record.id);
    if (kept.length >= options.limit) {
      break;
    }
  }

  return kept;
};

/** One group an agent made out of things the program sent. */
export interface IdGroupEntry {
  /** The label the agent gave the group; `''` when it named none. */
  readonly name: string;
  /** The ids it put in the group, all of them things the program sent. */
  readonly ids: readonly string[];
  /** Why they belong together, in the agent's words, trimmed to a line. */
  readonly why: string;
}

/** What one caller's group answer looks like. */
export interface IdGroupOptions {
  /** The array's own name, e.g. `groups`. */
  readonly key: string;
  /** The ids the program actually sent. */
  readonly knownIds: Iterable<string>;
  /** Longest label kept, and longest reason kept. */
  readonly limit?: number;
  /** Most groups to keep. */
  readonly maxGroups?: number;
  /** Fewest ids a group needs to be worth showing. */
  readonly minIds?: number;
}

/** Most groups kept when a caller does not say. */
export const DEFAULT_MAX_GROUPS = 5;

/**
 * Reads the groups an agent made.
 *
 * The same rules as {@link readIdAnswer}, for the other shape a choice takes: an
 * answer that puts **several** things the program sent under a label it invented
 * (`{"groups":[{"name":"读书","ids":["技术","方法"],"why":"…"}]}`). Naming several
 * things is why this is not `readIdAnswer` with a wider field: what has to be
 * filtered and counted is the list inside each entry.
 *
 * A group keeps only the ids that were sent, and a group left with fewer than
 * `minIds` of them is dropped — a proposal the user cannot act on is not a
 * proposal.
 *
 * @param answer - What the agent answered.
 * @param options - The array's name, what was sent, and the caps.
 * @returns The groups that can be acted on, in the agent's order.
 */
export const readGroupAnswer = (
  answer: string,
  options: IdGroupOptions,
): readonly IdGroupEntry[] => {
  const json = firstObject(answer);
  if (json === null) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }

  const known = new Set(options.knownIds);
  const entries = (parsed as Readonly<Record<string, unknown>>)[options.key];
  if (!Array.isArray(entries)) {
    return [];
  }

  const limit = options.limit ?? DEFAULT_WHY_LIMIT;
  const maxGroups = options.maxGroups ?? DEFAULT_MAX_GROUPS;
  const minIds = options.minIds ?? 2;
  const kept: IdGroupEntry[] = [];

  for (const entry of entries) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const record = entry as {
      readonly name?: unknown;
      readonly ids?: unknown;
      readonly why?: unknown;
    };
    if (typeof record.name !== 'string' || !Array.isArray(record.ids)) {
      continue;
    }

    const name = record.name.trim().slice(0, limit);
    if (name === '') {
      continue;
    }

    const ids: string[] = [];
    for (const id of record.ids) {
      if (typeof id === 'string' && known.has(id) && !ids.includes(id)) {
        ids.push(id);
      }
    }
    if (ids.length < minIds) {
      continue;
    }

    kept.push({
      name,
      ids,
      why: typeof record.why === 'string' ? record.why.trim().slice(0, limit) : '',
    });
    if (kept.length >= maxGroups) {
      break;
    }
  }

  return kept;
};
