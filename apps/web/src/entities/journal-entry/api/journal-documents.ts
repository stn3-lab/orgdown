/**
 * Documents, notes and the index helpers built over them.
 *
 * Notes are part of the graph, not a separate island: this module answers what a
 * document is, what points at it and what it points at, so the link graph, the
 * query engine and the revisit material all read one snapshot the same way.
 */

import {
  documentId,
  extractTasks,
  findHeadingByAnchor,
  lineOfOffset,
  lineTextOf,
  notePath,
  parseNoteFile,
  parseReference,
  referencesInText,
  replaceNoteBody,
  updateJournalEntry,
  type NoteIdentity,
} from '@orgdown/orgdown-core';
import { buildTagIndex, type TagSummary } from '@orgdown/orgdown-index';
import { findMentions, linkMentionIn } from '@/entities/journal-entry/model/mentions';
import {
  contextOf,
  snippetOfText,
  tagsOfDocument,
  tagTokensOfDocument,
  targetsOf,
} from './journal-snapshot';
import type {
  BacklinkSource,
  DocumentIndexEntry,
  DocumentMaterial,
  JournalRepository,
  PreviewDocument,
  WorkspaceActivity,
  WorkspaceStats,
} from './journal-types';
import type { JournalContext } from './journal-context';

/**
 * Builds the tag vocabulary.
 *
 * Shared by the vocabulary method and the statistics page so the two cannot
 * count tags differently (`F-OE-010`, `F-DP-004`).
 *
 * @param context - The repository's shared state.
 * @returns Tags, most used first.
 */
const readTags = async (context: JournalContext): Promise<readonly TagSummary[]> => {
  const { documents } = await context.readSnapshot();
  return buildTagIndex(
    documents.map((document) => ({
      // A document id, not an entry id: the vocabulary spans the workspace,
      // and a note's tags are as real as an entry's.
      entryId: documentId(document.kind, document.id),
      tags: tagTokensOfDocument(document),
    })),
  ).tags;
};

/**
 * Builds the document and index commands.
 * @param context - The repository's shared state.
 * @returns Document lookups, the link graph, statistics and the material rules read.
 */
export const createDocumentCommands = (
  context: JournalContext,
): Pick<
  JournalRepository,
  | 'documentsByKeys'
  | 'documentById'
  | 'backlinksFor'
  | 'mentionSourcesFor'
  | 'linkMention'
  | 'referencesFrom'
  | 'stats'
  | 'tags'
  | 'activity'
  | 'documentMaterial'
  | 'noteIdentities'
> => ({
  documentsByKeys: async (keys) => {
    const { documents } = await context.readSnapshot();
    const byKey = new Map(
      documents.map((document) => [documentId(document.kind, document.id), document] as const),
    );
    return keys.flatMap((key): readonly DocumentIndexEntry[] => {
      const document = byKey.get(key);
      return document === undefined
        ? []
        : [
            {
              kind: document.kind,
              id: document.id,
              title: document.label,
              snippet: snippetOfText(document.text),
            },
          ];
    });
  },

  documentById: async (kind, id): Promise<PreviewDocument | null> => {
    const { documents } = await context.readSnapshot();
    const found = documents.find(
      (document) => document.kind === kind && document.id === id,
    );
    return found === undefined
      ? null
      : {
          kind: found.kind,
          id: found.id,
          label: found.label,
          day: found.day,
          text: found.text,
        };
  },

  backlinksFor: async (kind, id): Promise<readonly BacklinkSource[]> => {
    const { documents, links, noteIdentities } = await context.readSnapshot();
    const byId = new Map(
      documents.map((document) => [documentId(document.kind, document.id), document]),
    );
    const target = documentId(kind, id);

    return links
      .backlinksFor(target)
      .flatMap((sourceId): BacklinkSource[] => {
        const source = byId.get(sourceId);
        // An unknown source is a stale id, not something to invent a row for.
        return source === undefined
          ? []
          : [
              {
                kind: source.kind,
                id: source.id,
                label: source.label,
                day: source.day,
                ...contextOf(source.sourceText, target, noteIdentities),
              },
            ];
      });
  },

  mentionSourcesFor: async (slug, title) => {
    const { documents, links } = await context.readSnapshot();
    const target = documentId('note', slug);
    const linked = new Set(links.backlinksFor(target));

    return findMentions(
      documents.map((document) => ({
        id: document.id,
        kind: document.kind,
        label: document.label,
        text: document.text,
      })),
      title,
    ).filter((mention) => {
      // A note never mentions itself, and a document that links here is not an
      // *unlinked* mention — it is what the user already did.
      const namespaced = documentId(mention.kind, mention.id);
      return namespaced !== target && !linked.has(namespaced);
    });
  },

  linkMention: async (mention, reference) => {
    if (mention.kind === 'journal') {
      const { entries } = await context.readSnapshot();
      const ref = entries.find((candidate) => candidate.entry.id === mention.id);
      if (ref === undefined) {
        return false;
      }

      const next = linkMentionIn(ref.entry.content, mention, reference);
      if (next === null) {
        return false;
      }

      // The same write an in-place edit performs: one bucket, one entry, one
      // step in the history.
      const text = await context.readBucketText(ref.bucket);
      await context.writeWithHistory(
        ref.bucket.path,
        updateJournalEntry(text, ref.entry.id, next, context.now()),
      );
      return true;
    }

    /*
     * A note lives in another repository, but the write is still a line edit
     * of a file this one can read: the body is parsed for the same reason the
     * mention was found there, so the range means the same thing.
     */
    const path = notePath(mention.id);
    const text = await context.storage.readText(path);
    if (text === null) {
      return false;
    }
    const parsed = parseNoteFile(path, text);
    if (parsed === null) {
      return false;
    }

    const linkedBody = linkMentionIn(parsed.body, mention, reference);
    const next = linkedBody === null ? null : replaceNoteBody(text, path, linkedBody);
    if (next === null) {
      return false;
    }

    await context.writeWithHistory(path, next);
    return true;
  },

  referencesFrom: async (kind, id): Promise<readonly BacklinkSource[]> => {
    const { documents, noteIdentities } = await context.readSnapshot();
    const byId = new Map(
      documents.map((document) => [documentId(document.kind, document.id), document]),
    );
    const source = byId.get(documentId(kind, id));
    if (source === undefined) {
      return [];
    }

    return referencesInText(source.sourceText, noteIdentities)
      .map((occurrence) => ({ parsed: parseReference(occurrence.reference), at: occurrence.index }))
      .flatMap(({ parsed, at }): BacklinkSource[] => {
        if (parsed === null) {
          return [];
        }
        const target = byId.get(documentId(parsed.kind, parsed.id));
        /*
         * Where the link is written, in the document that holds it: the same
         * answer `backlinksFor` gives from the other side (`ADR-0061`), so a
         * list of references can point at the sentence either way round.
         */
        const line = lineOfOffset(source.sourceText, at);
        const context = lineTextOf(source.sourceText, line).trim();
        /*
         * A dangling reference still gets a row: the user wrote it, and a link
         * that silently disappears is worse than one that says the target is
         * missing.
         */
        if (target === undefined) {
          return [{ kind: parsed.kind, id: parsed.id, label: parsed.id, day: '', line, context }];
        }

        /*
         * A reference that names a section reads as "note › section": the note
         * is where it lands, and the heading is what the user meant. A section
         * that has since been renamed or deleted falls back to the note alone,
         * which is still where the link goes.
         */
        const heading =
          parsed.anchor === null ? null : findHeadingByAnchor(target.text, parsed.anchor);

        return [
          {
            kind: target.kind,
            id: target.id,
            label: heading === null ? target.label : `${target.label} › ${heading.title}`,
            day: target.day,
            line,
            context,
          },
        ];
      });
  },

  stats: async (): Promise<WorkspaceStats> => {
    const { documents } = await context.readSnapshot();
    const days = new Set(
      documents
        .filter((document) => document.kind === 'journal')
        .map((document) => document.day),
    );

    return {
      entries: documents.filter((document) => document.kind === 'journal').length,
      // A day with no date is not a day: counting it would inflate the number.
      days: [...days].filter((day) => day !== '').length,
      characters: documents.reduce(
        (total, document) => total + document.text.replace(/\s/g, '').length,
        0,
      ),
    };
  },

  tags: () => readTags(context),

  activity: async (): Promise<WorkspaceActivity> => {
    const { documents } = await context.readSnapshot();
    const counted = new Map<string, { entries: number; characters: number }>();

    for (const document of documents) {
      // A note belongs to no day, and the heatmap is about the habit of
      // writing one; an undated entry is a capture whose day was lost.
      if (document.kind !== 'journal' || document.day === '') {
        continue;
      }

      const current = counted.get(document.day) ?? { entries: 0, characters: 0 };
      current.entries += 1;
      current.characters += document.text.replace(/\s/g, '').length;
      counted.set(document.day, current);
    }

    return {
      days: [...counted]
        .map(([day, counts]) => ({ day, ...counts }))
        .sort((left, right) => left.day.localeCompare(right.day)),
      tags: await readTags(context),
    };
  },

  /*
   * The rules that decide what is worth going back to live in the interface,
   * not here: this answers *what the workspace knows*, and a rule that reads
   * like a sentence belongs where a reader can check it against the sentence
   * the user sees.
   */
  documentMaterial: async (): Promise<readonly DocumentMaterial[]> => {
    const { documents, links, noteIdentities } = await context.readSnapshot();

    return Promise.all(
      documents.map(async (document): Promise<DocumentMaterial> => {
        const key = documentId(document.kind, document.id);
        return {
          kind: document.kind,
          id: document.id,
          key,
          title: document.label,
          snippet: snippetOfText(document.text),
          /*
           * An entry carries the day it was written. A note has none in the
           * file, so the file's own time answers instead — and a carrier that
           * cannot report one says `''` rather than "today", which every
           * age-based rule has to handle rather than misread as fresh
           * (`ADR-0020`, `ADR-0049`).
           */
          day:
            document.kind === 'journal' ? document.day : await context.dayOfFile(document.path),
          text: document.text,
          tags: tagsOfDocument(document),
          references: targetsOf(document.text, noteIdentities),
          backlinks: links.countFor(key),
          openTasks: extractTasks(document.text, document.taskKeywords).filter(
            (task) => !task.done,
          ).length,
        };
      }),
    );
  },

  noteIdentities: async (): Promise<readonly NoteIdentity[]> =>
    (await context.readSnapshot()).noteIdentities,
});
