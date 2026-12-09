/**
 * Search, filters and the query engine.
 *
 * Plain words go through the two scans below; a query with a filter is answered
 * by the index engine over one namespaced list of documents. Both paths read the
 * same snapshot and the same clock, so the box, a rule and a count cannot
 * disagree about what a condition means.
 */

import {
  documentId,
  extractTasks,
  foldForMatch,
  parseDocumentId,
  type NoteIdentity,
} from '@orgdown/orgdown-core';
import {
  findFolded,
  parseQuery,
  queryDocuments,
  searchDocuments,
  type BacklinkIndex,
  type DocumentMatch,
  type QueryDocument,
} from '@orgdown/orgdown-index';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import {
  SEARCH_LIMIT,
  type IndexedDocument,
  type JournalEntryRef,
  type JournalRepository,
  type RuleMatch,
} from './journal-types';
import { targetsOf, tagsOfDocument } from './journal-snapshot';
import type { JournalContext } from './journal-context';

/**
 * Finds entries whose content, day or id contains the words.
 * @param context - The repository's shared state.
 * @param query - What to look for.
 * @param limit - Maximum matches.
 * @returns Matching entries.
 */
export const searchEntries = async (
  context: JournalContext,
  query: string,
  limit: number,
): Promise<readonly JournalEntryRef[]> => {
  const needle = foldForMatch(query);
  if (needle === '') {
    return [];
  }

  // Filtering the snapshot keeps typing cheap: the journal is read once per
  // change, not once per keystroke.
  return (await context.readSnapshot())
    .entries
    .filter(
      (ref) =>
        /*
         * The same fold the workspace search uses (`ADR-0171`): a query typed
         * with the space an IME inserts, or with full-width punctuation, has
         * to find the entry that holds the phrase written the other way.
         */
        findFolded(ref.entry.content, needle) !== null ||
        foldForMatch(ref.entry.day).includes(needle) ||
        /*
         * Matching the id makes an entry addressable: the id is stable and
         * unique, so a suggestion can point at exactly one entry without a
         * block-reference scheme existing yet.
         */
        foldForMatch(ref.entry.id).includes(needle),
    )
    .slice(0, limit);
};

/**
 * Finds notes whose title or body contains the words.
 * @param context - The repository's shared state.
 * @param query - What to look for.
 * @param limit - Maximum matches.
 * @returns Matching notes.
 */
export const searchNotes = async (
  context: JournalContext,
  query: string,
  limit: number,
): Promise<readonly DocumentMatch[]> => {
  const { documents } = await context.readSnapshot();
  return searchDocuments(
    documents
      .filter((document) => document.kind === 'note')
      .map((document) => ({
        id: document.id,
        title: document.label,
        text: document.text,
      })),
    query,
    limit,
  );
};

/**
 * Shapes the snapshot's documents for the query engine.
 *
 * Extracting tags, tasks and references is parsing, which is core's job, and
 * it happens here — on the filtered path only, so plain typing never pays for
 * it. The search and the count share this one function: a view whose number
 * disagreed with what opening it lists would be worse than no number.
 *
 * @param documents - The snapshot's documents.
 * @param links - The link graph built from them.
 * @param noteIdentities - The notes, for resolving a name written in a link.
 * @returns Documents the query engine can read.
 */
export const toQueryDocuments = (
  documents: readonly IndexedDocument[],
  links: BacklinkIndex,
  noteIdentities: readonly NoteIdentity[],
): readonly QueryDocument[] =>
  documents.map((document) => {
    const id = documentId(document.kind, document.id);
    const tasks = extractTasks(document.text, document.taskKeywords).map((task) => ({
      done: task.done,
      due: task.deadline?.day ?? task.scheduled?.day ?? null,
    }));
    return {
      id,
      title: document.label,
      text: document.text,
      path: document.path,
      kind: document.kind,
      // A note has no day; `dateFilterMatches` reads a missing day as "not
      // applicable", which is why the field is only set when there is one.
      ...(document.day === '' ? {} : { day: document.day }),
      tags: tagsOfDocument(document),
      tasks,
      // The graph, so a query can ask about the ends of it (`F-OE-014`
      // US14.3): what points at this, what does it point at, and does any of
      // it point at nothing.
      targets: targetsOf(document.sourceText, noteIdentities),
      backlinks: links.backlinksFor(id),
      // The drawer facts travel with the document, so a `prop:` query is
      // answered from the same snapshot every other view uses.
      properties: document.properties,
    };
  });

/**
 * Builds the query-facing methods.
 * @param context - The repository's shared state.
 * @returns `countMatches`, `matchingDocuments`, `queryWorkspace`, `matchesQuery`.
 */
export const createSearchQueries = (
  context: JournalContext,
): Pick<
  JournalRepository,
  'countMatches' | 'matchingDocuments' | 'queryWorkspace' | 'matchesQuery'
> => {
  const today = (): string => toLocalDay(new Date(context.now()));

  return {
    countMatches: async (query) => {
      const parsed = parseQuery(query);
      if (parsed.plain) {
        // The plain case is the same two scans the box runs, uncapped: a view's
        // number has to be the number of things opening it would list.
        const [entries, notes] = await Promise.all([
          searchEntries(context, query, Number.MAX_SAFE_INTEGER),
          searchNotes(context, query, Number.MAX_SAFE_INTEGER),
        ]);
        return entries.length + notes.length;
      }

      const { documents, links, noteIdentities } = await context.readSnapshot();
      return queryDocuments(toQueryDocuments(documents, links, noteIdentities), query, {
        today: today(),
      }).length;
    },

    matchingDocuments: async (query) => {
      if (query.trim() === '') {
        return [];
      }

      const { documents, links, noteIdentities } = await context.readSnapshot();
      const indexed = toQueryDocuments(documents, links, noteIdentities);
      /*
       * The same engine a rule is judged by (`matchesQuery`), asked about all of
       * them at once rather than one at a time: a plan and a rule cannot disagree
       * about what a condition means if they ask the same question.
       */
      const matches = queryDocuments(indexed, query, {
        today: today(),
      });
      const byId = new Map(indexed.map((document) => [document.id, document]));

      return matches.flatMap((match): RuleMatch[] => {
        const document = byId.get(match.id);
        const parsed = parseDocumentId(match.id);
        if (document === undefined || parsed === null) {
          return [];
        }
        return [
          {
            kind: parsed.kind,
            id: parsed.id,
            title: match.title,
            path: document.path ?? '',
            day: document.day ?? '',
            tags: document.tags ?? [],
          },
        ];
      });
    },

    queryWorkspace: async (query, limit = SEARCH_LIMIT) => {
      const parsed = parseQuery(query);
      if (parsed.plain) {
        // The plain case is the old path exactly: two scans over one snapshot.
        const [entries, notes] = await Promise.all([
          searchEntries(context, query, limit),
          searchNotes(context, query, limit),
        ]);
        return { entries, notes };
      }

      const { entries, documents, links, noteIdentities } = await context.readSnapshot();
      /*
       * A filter needs to see each document the way the query engine does, and
       * extracting that is parsing — which is core's job. It happens here, on
       * the filtered path only, so plain typing never pays for it.
       */
      const indexed = toQueryDocuments(documents, links, noteIdentities);

      // The same clock the captures use, so "due:week" means the same week as
      // everything else in this workspace.
      const matches = queryDocuments(indexed, query, { today: today(), limit });
      const matchedEntryIds = new Set(
        matches
          .map((match) => parseDocumentId(match.id))
          .filter((parsedId) => parsedId?.kind === 'journal')
          .map((parsedId) => parsedId?.id),
      );

      return {
        entries: entries.filter((ref) => matchedEntryIds.has(ref.entry.id)),
        notes: matches.flatMap((match) => {
          const parsedId = parseDocumentId(match.id);
          return parsedId?.kind === 'note'
            ? [{ id: parsedId.id, title: match.title, snippet: match.snippet }]
            : [];
        }),
      };
    },

    matchesQuery: async (target, query) => {
      if (query.trim() === '') {
        return false;
      }

      const { documents, links, noteIdentities } = await context.readSnapshot();
      const wanted = documentId(target.kind, target.id);
      const document = documents.find(
        (candidate) => documentId(candidate.kind, candidate.id) === wanted,
      );
      if (document === undefined) {
        return false;
      }

      /*
       * One document through the same pipeline the box uses: the same shaping
       * (`toQueryDocuments`), the same parser, the same engine and the same
       * clock, so a rule and a search cannot disagree about what "due:today"
       * means.
       */
      return (
        queryDocuments(toQueryDocuments([document], links, noteIdentities), query, {
          today: today(),
          limit: 1,
        }).length > 0
      );
    },
  };
};
