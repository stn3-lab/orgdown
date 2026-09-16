/**
 * Filters over documents (`F-OE-014`).
 *
 * Keyword search answers "where did I write this"; this answers "show me what
 * is like this" — the things due this week, the notes about a tag, what I have
 * not finished. The two compose: a query is free words plus filters, and the
 * words are still matched by {@link searchDocuments}, so the plain case keeps
 * working exactly as it did.
 *
 * The syntax is small on purpose, and **a token that is not understood stays
 * free text**: a typo becomes a search for the word the user typed rather than
 * an empty result they cannot explain.
 *
 * ```text
 * tag:work todo:open due:week in:note has:image
 * cluster:读书/技术  (the documents that join a name — `ADR-0126`)
 * prop:CAPTURED_APP=com.apple.Safari  (has that property, value contains this)
 * -tag:archive after:2026-09-01 before:2026-09-30
 * (tag:work or tag:home) todo:open
 * ```
 *
 * Filters next to each other are ANDed, `or` disjoins, parentheses group, and a
 * leading `-` negates whatever it is in front of — including a group. Words
 * written next to each other are one phrase, exactly as they were before the
 * boolean operators existed, so `会议 记录` keeps meaning what it meant.
 *
 * Everything is derived from the text at read time, so nothing here has to be
 * kept in step with the files (`ADR-0002`).
 */

import { searchDocuments, type DocumentMatch, type SearchableDocument } from './search.ts';

/** What a filter looks at. */
export type QueryField =
  | 'tag'
  | 'todo'
  | 'due'
  | 'after'
  | 'before'
  | 'in'
  | 'has'
  | 'link'
  | 'prop'
  /** Part of the document's title. */
  | 'title'
  /** Part of where the document lives. */
  | 'path'
  /**
   * The cluster a document belongs to (`F-OE-013`, `ADR-0126`).
   *
   * A cluster is a **name the workspace already uses**, so this filter asks the
   * two questions a name can be answered with — does the document carry the tag
   * (or one written under it), and does it point at the note with that name —
   * and matches when either says yes.
   */
  | 'cluster';

/** One filter, as written. */
export interface QueryFilter {
  readonly field: QueryField;
  /** Value, lower-cased. */
  readonly value: string;
  /** Whether it was written with a leading `-`. */
  readonly negated: boolean;
}

/**
 * One node of a parsed query.
 *
 * A tree rather than a list of filters, because `or` and parentheses make the
 * shape of a query part of its meaning: `tag:a tag:b or tag:c` has two answers
 * depending on how it is grouped, and only a structure can say which one the
 * user wrote.
 */
export type QueryNode =
  /** A phrase, lower-cased: words written next to each other. */
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'filter'; readonly filter: QueryFilter }
  | { readonly kind: 'and'; readonly nodes: readonly QueryNode[] }
  | { readonly kind: 'or'; readonly nodes: readonly QueryNode[] }
  | { readonly kind: 'not'; readonly node: QueryNode };

/** A query: the expression to evaluate, and the filters it mentions. */
export interface ParsedQuery {
  /**
   * What to evaluate.
   *
   * Never `null`: a query that cannot be read — unbalanced parentheses, a
   * dangling `or` — comes back as a search for the whole input, which is the
   * same promise the tokenizer makes about a mistyped filter (`F-OE-014`).
   */
  readonly node: QueryNode;
  /** Every filter written, left to right, for questions about the filters. */
  readonly filters: readonly QueryFilter[];
  /**
   * Whether nothing but words was written.
   *
   * The caller can answer that with the two scans it already had, which is what
   * keeps plain search exactly as fast and as forgiving as it was.
   */
  readonly plain: boolean;
}

/** The values each field understands, where the set is closed. */
export const FIELD_VALUES: Partial<Record<QueryField, readonly string[]>> = {
  todo: ['open', 'done', 'none'],
  due: ['overdue', 'today', 'week', 'none'],
  in: ['journal', 'note'],
  has: ['task', 'done', 'link', 'image', 'attachment', 'outlink', 'inlink', 'dangling'],
};

/** Every field a filter may name. Anything else stays a word. */
export const QUERY_FIELDS: readonly QueryField[] = [
  'tag',
  'todo',
  'due',
  'after',
  'before',
  'in',
  'has',
  'link',
  'prop',
  'title',
  'path',
  'cluster',
];

/** Matches `field:value` or `-field:value`. */
const FILTER_TOKEN = /^(-)?([a-z]+):(\S+)$/i;

/** A day, as the journal writes it. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads a query.
 * @param input - What the user typed.
 * @returns The expression, the filters it mentions, and whether it is only words.
 */
export const parseQuery = (input: string): ParsedQuery => {
  const filters: QueryFilter[] = [];
  const tokens = tokenize(input);
  const parsed = parseExpression(tokens, filters);

  if (parsed === null || parsed.next !== tokens.length) {
    /*
     * Unreadable. Falling back to the whole input as a phrase is what keeps a
     * half-typed `(tag:a` from emptying the screen: the user sees a search for
     * what they typed, which is something they can fix.
     */
    return {
      node: { kind: 'text', value: input.trim().toLowerCase() },
      filters: [],
      plain: true,
    };
  }

  return { node: parsed.node, filters, plain: parsed.node.kind === 'text' };
};

/**
 * Reads one token as a filter, or reports that it is a word.
 *
 * @param token - A token that is not a parenthesis or an operator.
 * @returns The filter, or `null` when the token is ordinary text.
 */
const toFilter = (token: string): QueryFilter | null => {
  const match = token.match(FILTER_TOKEN);
  if (match === null) {
    return null;
  }

  const field = (match[2] as string).toLowerCase() as QueryField;
  const value = (match[3] as string).toLowerCase();
  const allowed = FIELD_VALUES[field];

  // Unknown fields stay as words, and a closed set rejects values outside it.
  if (!QUERY_FIELDS.includes(field)) {
    return null;
  }
  if (allowed !== undefined && !allowed.includes(value)) {
    return null;
  }
  if ((field === 'after' || field === 'before') && !DAY.test(value)) {
    return null;
  }

  return { field, value, negated: match[1] === '-' };
};

/**
 * Splits a query into tokens.
 *
 * Parentheses are their own tokens even without spaces around them, because
 * `(tag:a or tag:b)` is how a person writes a group.
 *
 * @param input - What the user typed.
 * @returns Tokens in order.
 */
const tokenize = (input: string): readonly string[] => {
  const tokens: string[] = [];
  let current = '';

  const flush = (): void => {
    if (current !== '') {
      tokens.push(current);
      current = '';
    }
  };

  for (const character of input) {
    if (character === '(' || character === ')') {
      // A dash in front of a group (`-(tag:a or tag:b)`) is an operator, not
      // part of a word, so it is split off before the parenthesis.
      if (current === '-') {
        tokens.push('-');
        current = '';
      }
      flush();
      tokens.push(character);
    } else if (/\s/.test(character)) {
      flush();
    } else {
      current += character;
    }
  }

  flush();
  return tokens;
};

/** The word that disjoins two conditions. */
const OR = 'or';

/** Whether a token is the `or` keyword, in any spelling. */
const isOr = (token: string | undefined): boolean => token?.toLowerCase() === OR;

interface ParseResult {
  readonly node: QueryNode;
  /** Index of the first token this expression did not consume. */
  readonly next: number;
}

/**
 * Parses an alternation: `a b or c`.
 *
 * @param tokens - All tokens.
 * @param filters - Collects the filters that were recognised, in order.
 * @param start - Index to start at.
 * @returns The node and where it stopped, or `null` when the input is unreadable.
 */
const parseExpression = (
  tokens: readonly string[],
  filters: QueryFilter[],
  start = 0,
): ParseResult | null => {
  const first = parseSequence(tokens, filters, start);
  if (first === null) {
    return null;
  }

  const branches: QueryNode[] = [first.node];
  let next = first.next;
  while (isOr(tokens[next])) {
    const branch = parseSequence(tokens, filters, next + 1);
    if (branch === null) {
      return null;
    }
    branches.push(branch.node);
    next = branch.next;
  }

  return { node: branches.length === 1 ? first.node : { kind: 'or', nodes: branches }, next };
};

/**
 * Parses a run of conditions that all have to hold.
 *
 * Words written next to each other become one phrase rather than two
 * conditions: that is what they meant before `or` existed, and a phrase is the
 * stricter, more predictable reading.
 *
 * @param tokens - All tokens.
 * @param filters - Collects the filters that were recognised, in order.
 * @param start - Index to start at.
 * @returns The node and where it stopped, or `null` when the input is unreadable.
 */
const parseSequence = (
  tokens: readonly string[],
  filters: QueryFilter[],
  start: number,
): ParseResult | null => {
  const nodes: QueryNode[] = [];
  let phrase: string[] = [];
  let next = start;

  const flushPhrase = (): void => {
    if (phrase.length > 0) {
      nodes.push({ kind: 'text', value: phrase.join(' ') });
      phrase = [];
    }
  };

  while (next < tokens.length) {
    const token = tokens[next] as string;
    if (token === ')' || isOr(token)) {
      break;
    }

    const unary = parseUnary(tokens, filters, next);
    if (unary === null) {
      return null;
    }
    if (unary.node.kind === 'text') {
      phrase.push(unary.node.value);
    } else {
      flushPhrase();
      nodes.push(unary.node);
    }
    next = unary.next;
  }

  flushPhrase();
  if (nodes.length === 0) {
    return null;
  }
  return { node: nodes.length === 1 ? (nodes[0] as QueryNode) : { kind: 'and', nodes }, next };
};

/**
 * Parses one condition, with any number of `-` in front of it.
 *
 * @param tokens - All tokens.
 * @param filters - Collects the filters that were recognised, in order.
 * @param start - Index to start at.
 * @returns The node and where it stopped, or `null` when the input is unreadable.
 */
const parseUnary = (
  tokens: readonly string[],
  filters: QueryFilter[],
  start: number,
): ParseResult | null => {
  const token = tokens[start];
  if (token === undefined || token === ')' || isOr(token)) {
    return null;
  }

  if (token === '(') {
    const inner = parseExpression(tokens, filters, start + 1);
    if (inner === null || tokens[inner.next] !== ')') {
      return null;
    }
    return { node: inner.node, next: inner.next + 1 };
  }

  // A dash on its own negates whatever follows, a group included.
  if (token === '-') {
    const inner = parseUnary(tokens, filters, start + 1);
    return inner === null ? null : { node: { kind: 'not', node: inner.node }, next: inner.next };
  }

  const filter = toFilter(token);
  if (filter !== null) {
    filters.push(filter);
    const node: QueryNode = { kind: 'filter', filter };
    return { node: filter.negated ? { kind: 'not', node } : node, next: start + 1 };
  }

  // A word, and `-word` is the same word negated.
  if (token.startsWith('-') && token.length > 1) {
    return {
      node: { kind: 'not', node: { kind: 'text', value: token.slice(1).toLowerCase() } },
      next: start + 1,
    };
  }

  return { node: { kind: 'text', value: token.toLowerCase() }, next: start + 1 };
};

/** A task, as far as a filter cares. */
export interface QueryTask {
  readonly done: boolean;
  /** Day it is due, `YYYY-MM-DD`, or `null`. */
  readonly due: string | null;
}

/**
 * A document a query can look at.
 *
 * The derived facts — tags, tasks, which family it belongs to — are supplied by
 * the caller, because extracting them is parsing and parsing lives in
 * `@orgdown/orgdown-core`. This package stays a set of pure views.
 */
export interface QueryDocument extends SearchableDocument {
  readonly kind?: 'journal' | 'note';
  /**
   * Where the document lives, as the user would say it.
   *
   * A note is its file (`notes/reading.org`); a journal entry is the bucket file
   * that holds it (`journal/2026/2026-09-14.org`), which several entries share —
   * asking for the file that holds a thought is a question people do ask
   * (`ADR-0049`). Absent when the caller does not know, and then `path:` matches
   * nothing rather than guessing.
   */
  readonly path?: string;
  /** Local day, for the two date filters: `YYYY-MM-DD`. */
  readonly day?: string;
  /** Tags the document mentions. */
  readonly tags?: readonly string[];
  /** Tasks it contains, with their due days. */
  readonly tasks?: readonly QueryTask[];
  /**
   * Namespaced ids this document points at, resolved or not.
   *
   * Supplied by the caller for the same reason tags are: turning text into
   * references is parsing (`F-OE-014` US14.3).
   */
  readonly targets?: readonly string[];
  /** Namespaced ids of the documents that point at this one. */
  readonly backlinks?: readonly string[];
  /**
   * What the document's property drawers and keywords say (`F-OE-014` US14.2).
   *
   * Supplied by the caller for the same reason tags are: reading a drawer is
   * parsing, and parsing lives in `@orgdown/orgdown-core`
   * ({@link readDocumentProperties}). Keys are compared case-insensitively.
   */
  readonly properties?: ReadonlyMap<string, string>;
}

const daysBetween = (from: string, to: string): number =>
  Math.round(
    (new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86_400_000,
  );

/** The day a document's next unfinished task is due, or `null`. */
const nextDue = (document: QueryDocument): string | null => {
  const days = (document.tasks ?? [])
    .filter((task) => !task.done && task.due !== null)
    .map((task) => task.due as string)
    .sort();
  return days[0] ?? null;
};

/**
 * Whether a tag is the one asked for, or one of its children.
 *
 * `tag:读书` finds everything in the `读书` namespace — `读书`, `读书/技术` — and
 * `tag:读书` does **not** find `读书笔记`: a prefix is not a path, and matching
 * by characters would make a filter mean something nobody asked for. Comparing
 * segments is what makes a namespace useful (`F-OE-010`, `F-OE-014`).
 *
 * @param candidate - Tag the document carries.
 * @param wanted - Tag the filter asks for.
 * @returns `true` when they match.
 */
const matchesTagPath = (candidate: string, wanted: string): boolean =>
  candidate === wanted || candidate.startsWith(`${wanted}/`);

/** Whether a document's text mentions a tag, or one inside it. */
const mentionsTag = (document: QueryDocument, tag: string): boolean =>
  (document.tags ?? []).some((candidate) => matchesTagPath(candidate.toLowerCase(), tag));

/**
 * The note a cluster is named after (`ADR-0126`).
 *
 * A note's name cannot contain a slash: `noteSlug` turns one into a dash and
 * `parseNotePath` refuses a path with a directory in it
 * (`packages/orgdown-core/src/notes/paths.ts`). So the note a cluster points at
 * is the one named by the **last segment** — `项目A` for `工作/项目A`.
 *
 * @param name - The cluster's name.
 * @returns The name of its note.
 */
export const clusterNoteName = (name: string): string =>
  name.split('/').filter((segment) => segment !== '').pop() ?? name;

/** How a document belongs to a cluster: by the tag, by a link, or both. */
export interface ClusterBelonging {
  /** It carries the tag, or one written under it. */
  readonly byTag: boolean;
  /** It points at the note with that name. */
  readonly byLink: boolean;
}

/**
 * Whether one document belongs to one cluster, and how.
 *
 * The rule lives here — beside the tag matcher and the link filter it is made of
 * — because two callers ask it: the `cluster:` filter wants a yes or no, and the
 * cluster's page wants the *why* for each row (`ADR-0126`). One rule, two
 * questions; a second copy would eventually disagree with the first.
 *
 * @param document - Document to test.
 * @param name - The cluster's name.
 * @returns Which of the two memberships hold.
 */
export const clusterBelonging = (document: QueryDocument, name: string): ClusterBelonging => ({
  byTag: mentionsTag(document, name.toLowerCase()),
  byLink: (document.targets ?? []).some((target) => {
    const wanted = `note:${clusterNoteName(name)}`.toLowerCase();
    return target.toLowerCase() === wanted;
  }),
});

/**
 * Reports whether one filter matches.
 * @param document - Document to test.
 * @param filter - Filter to apply.
 * @param context - Today's day, and the ids the workspace actually has.
 * @returns `true` when it matches.
 */
const matchesFilter = (
  document: QueryDocument,
  filter: QueryFilter,
  context: { readonly today: string; readonly knownIds: ReadonlySet<string> },
): boolean => {
  const { today } = context;

  switch (filter.field) {
    case 'tag':
      return mentionsTag(document, filter.value);

    case 'in':
      return document.kind === filter.value;

    case 'after':
      return document.day !== undefined && document.day >= filter.value;

    case 'before':
      return document.day !== undefined && document.day <= filter.value;

    case 'todo': {
      const tasks = document.tasks ?? [];
      if (filter.value === 'none') {
        return tasks.length === 0;
      }
      return filter.value === 'open'
        ? tasks.some((task) => !task.done)
        : tasks.some((task) => task.done);
    }

    case 'due': {
      const due = nextDue(document);
      if (filter.value === 'none') {
        return due === null;
      }
      if (due === null) {
        return false;
      }
      const days = daysBetween(today, due);
      if (filter.value === 'overdue') {
        return days < 0;
      }
      if (filter.value === 'today') {
        return days === 0;
      }
      return days > 0 && days <= 7;
    }

    case 'has': {
      const text = document.text;
      switch (filter.value) {
        case 'link':
          return text.includes('[[');
        case 'image':
          return /\[\[file:[^\]]+\.(?:png|jpe?g|gif|webp|avif)/i.test(text);
        case 'attachment':
          return text.includes('[[file:');
        case 'task':
          return (document.tasks ?? []).length > 0 || /^\s*[-+]\s+\[[ xX-]\]/m.test(text);
        case 'outlink':
          return (document.targets ?? []).length > 0;
        case 'inlink':
          return (document.backlinks ?? []).length > 0;
        case 'dangling':
          // A reference to something the workspace does not have: the broken
          // link US14.3 is about.
          return (document.targets ?? []).some((target) => !context.knownIds.has(target));
        default:
          return (document.tasks ?? []).some((task) => task.done);
      }
    }

    case 'title':
      /*
       * A substring, not equality: titles are sentences, and someone looking for
       * one remembers a piece of it. Case-insensitive, like every other filter —
       * the query language has no way to say "and this time I meant capitals".
       */
      return document.title.toLowerCase().includes(filter.value);

    case 'path':
      /*
       * Where the document lives, as the workspace would write it. A note is its
       * own file; a journal entry is the bucket file holding it, which several
       * entries share — so `path:2026-09` finds everything written that month,
       * entry by entry (`ADR-0049`).
       */
      return (document.path ?? '').toLowerCase().includes(filter.value);

    case 'link':
      /*
       * `link:reading` finds what points at the note with that slug, and
       * `link:note:reading` is the same filter spelled in full — an id is what
       * the text contains, and a person should not have to know which half of
       * it to type.
       *
       * Compared lower-cased on both sides, like every other filter: a value
       * arrives lower-cased (`parseFilter`) and an id keeps the user's own
       * spelling, so `link:项目A` used to match nothing while `tag:项目A` — the
       * same name, a different filter — matched. Found by the first surface
       * that asks `link:` about a name with a capital in it (`ADR-0126`).
       */
      return (document.targets ?? []).some((target) => {
        const normalized = target.toLowerCase();
        return normalized === filter.value || normalized.endsWith(`:${filter.value}`);
      });

    case 'cluster': {
      /*
       * `cluster:项目A` is the same two questions the cluster's own page asks
       * (`ADR-0126`), so a view, a rule or a report can name a cluster without
       * learning a second syntax. Either half is enough — a document belongs by
       * carrying the name or by pointing at it.
       */
      const belonging = clusterBelonging(document, filter.value);
      return belonging.byTag || belonging.byLink;
    }

    case 'prop': {
      /*
       * `prop:KEY` asks whether the property is there at all; `prop:KEY=text`
       * also asks what it says. The value is matched as the text it contains,
       * because the useful questions about a property are usually about part of
       * it — a window title, an id, a URL — and an exact match would make the
       * user type the whole thing to ask about a piece of it.
       */
      const equals = filter.value.indexOf('=');
      const wanted = equals === -1 ? filter.value : filter.value.slice(0, equals);
      const needle = equals === -1 ? null : filter.value.slice(equals + 1);

      for (const [key, value] of document.properties ?? new Map<string, string>()) {
        if (key.toLowerCase() !== wanted) {
          continue;
        }
        return needle === null || value.toLowerCase().includes(needle);
      }
      return false;
    }
  }
};

/**
 * The line that explains a match when there are no words to find.
 * @param document - Matching document.
 * @param filters - Filters that were applied.
 * @returns A snippet, or an empty string when nothing is more useful than the
 *   title.
 */
const evidenceLine = (document: QueryDocument, filters: readonly QueryFilter[]): string => {
  const lines = document.text.split('\n');

  /*
   * A property is not in the text at all — an entry's drawer is above the
   * content OrgDown hands to the view — so the evidence for a property match is
   * the property itself, written the way the file writes it.
   */
  const property = filters.find((filter) => filter.field === 'prop');
  if (property !== undefined) {
    const equals = property.value.indexOf('=');
    const wanted = equals === -1 ? property.value : property.value.slice(0, equals);
    for (const [key, value] of document.properties ?? new Map<string, string>()) {
      if (key.toLowerCase() === wanted) {
        return `:${key}: ${value}`.trim();
      }
    }
  }

  /*
   * A title is not a line of the body either — for a note it is a property, for
   * an entry the first line was used as one — so the evidence is the title
   * itself, which is what the reader recognises.
   */
  const title = filters.find((filter) => filter.field === 'title');
  if (title !== undefined) {
    return document.title;
  }

  /*
   * A path is not in the text at all. It is the address of the file, and saying
   * it is the honest explanation: the match is about where the document is, not
   * about what it says.
   */
  const path = filters.find((filter) => filter.field === 'path');
  if (path !== undefined) {
    return document.path ?? '';
  }

  const tag = filters.find((filter) => filter.field === 'tag');

  if (tag !== undefined) {
    const line = lines.find((candidate) => candidate.toLowerCase().includes(`#${tag.value}`));
    if (line !== undefined) {
      return line.trim();
    }
  }

  /*
   * A cluster matches either because of a tag or because of a reference, so the
   * evidence is whichever of the two the document actually has — the line that
   * says the name, rather than the name alone.
   */
  const cluster = filters.find((filter) => filter.field === 'cluster');
  if (cluster !== undefined) {
    const name = cluster.value;
    const named = lines.find((candidate) => candidate.toLowerCase().includes(`#${name}`));
    if (named !== undefined) {
      return named.trim();
    }
    const segment = clusterNoteName(name).toLowerCase();
    const reference = lines.find(
      (candidate) =>
        candidate.toLowerCase().includes(`orgdown://note/${segment}`) ||
        candidate.toLowerCase().includes(`[[${segment}]]`),
    );
    if (reference !== undefined) {
      return reference.trim();
    }
  }

  const line = lines.find((candidate) => /^\s*[-+]\s+\[[ xX-]\]/.test(candidate));
  return line?.trim() ?? '';
};

/** Options for {@link queryDocuments}. */
export interface QueryOptions {
  /** Local day, `YYYY-MM-DD`; the relative date filters are read against it. */
  readonly today: string;
  /** Maximum matches. */
  readonly limit?: number;
}

/**
 * Finds documents matching a query.
 *
 * Filters are applied first and the words are matched against what is left, so
 * a filtered search is the same search over fewer documents — which is what
 * makes `tag:work notes` behave the way it reads.
 *
 * @param documents - Documents to look at.
 * @param query - What the user typed.
 * @param options - Today's day and the result cap.
 * @returns Matches, in document order.
 */
export const queryDocuments = (
  documents: readonly QueryDocument[],
  query: string,
  options: QueryOptions,
): readonly DocumentMatch[] => {
  const { node, filters } = parseQuery(query);
  if (query.trim() === '') {
    return [];
  }

  // What the workspace actually has, for the references that point at nothing.
  const context = {
    knownIds: new Set(documents.map((document) => document.id)),
    today: options.today,
  };

  const survivors = documents.filter((document) => matchesNode(document, node, context));
  const capped = options.limit === undefined ? survivors : survivors.slice(0, options.limit);

  return capped.map((document): DocumentMatch => {
    /*
     * The snippet is the first phrase of the query this document contains —
     * "show me the line I searched for" — and falls back to what explained a
     * filter match when the query had no words at all.
     */
    const phrase = firstMatchingPhrase(node, document);
    if (phrase === null) {
      return {
        id: document.id,
        title: document.title,
        snippet: evidenceLine(document, filters),
      };
    }

    const [match] = searchDocuments([document], phrase, 1);
    return (
      match ?? {
        id: document.id,
        title: document.title,
        snippet: evidenceLine(document, filters),
      }
    );
  });
};

/**
 * Evaluates one node against one document.
 *
 * @param document - Document to test.
 * @param node - Node to evaluate.
 * @param context - Today's day, and the ids the workspace actually has.
 * @returns `true` when the document satisfies the node.
 */
const matchesNode = (
  document: QueryDocument,
  node: QueryNode,
  context: { readonly today: string; readonly knownIds: ReadonlySet<string> },
): boolean => {
  switch (node.kind) {
    case 'text':
      return containsPhrase(document, node.value);
    case 'filter':
      return matchesFilter(document, node.filter, context);
    case 'and':
      return node.nodes.every((child) => matchesNode(document, child, context));
    case 'or':
      return node.nodes.some((child) => matchesNode(document, child, context));
    case 'not':
      return !matchesNode(document, node.node, context);
  }
};

/**
 * Whether a document contains a phrase.
 *
 * Title and body are searched together, and through `searchDocuments` rather
 * than a second `includes`: the plain search and the filtered one have to agree
 * about what "contains" means, or the same words would find different things
 * depending on whether a filter was typed next to them.
 *
 * @param document - Document to test.
 * @param phrase - Phrase to look for, lower-cased.
 * @returns `true` when it is there.
 */
const containsPhrase = (document: QueryDocument, phrase: string): boolean =>
  searchDocuments([document], phrase, 1).length > 0;

/**
 * The first phrase in the query that this document contains.
 *
 * Used for the snippet: a query with `or` has several possible reasons for a
 * match, and the honest one to show is the first the document actually holds.
 *
 * @param node - Node to walk.
 * @param document - Matching document.
 * @returns The phrase, or `null` when the query had no words.
 */
const firstMatchingPhrase = (node: QueryNode, document: QueryDocument): string | null => {
  switch (node.kind) {
    case 'text':
      return containsPhrase(document, node.value) ? node.value : null;
    case 'and':
    case 'or': {
      for (const child of node.nodes) {
        const found = firstMatchingPhrase(child, document);
        if (found !== null) {
          return found;
        }
      }
      return null;
    }
    case 'not':
      return null;
    case 'filter':
      return null;
  }
};
