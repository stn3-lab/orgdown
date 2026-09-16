/**
 * Reading a workspace from outside the application (`F-DP-007`).
 *
 * The command line already writes into the workspace (`F-CI-004.3`). This is
 * the other direction, and it exists for the same reason: a script that can
 * only put things in is half a tool.
 *
 * Nothing here parses Org by hand. The files are read with the same core
 * functions the application uses, and the query is answered by the same engine
 * (`@orgdown/orgdown-index`), so `orgdown search "tag:work"` and the search box
 * mean the same thing by the same words. What *is* repeated is the assembly —
 * which derived facts a document has — because the engine deliberately takes
 * parsed facts rather than text (`ADR-0002`: one format, one implementation,
 * and the format lives in core).
 */

import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  JOURNAL_DIRECTORY,
  NOTE_DIRECTORY,
  documentId,
  extractReferencesInText,
  extractTags,
  extractTasks,
  parseNoteFile,
  parseReference,
  readDocumentProperties,
  readJournalEntries,
  type ReferenceKind,
} from '@orgdown/orgdown-core';
import {
  buildBacklinkIndex,
  queryDocuments,
  type QueryDocument,
} from '@orgdown/orgdown-index';
import { type ExportBundle, type ExportDocument } from '@orgdown/orgdown-export';

/** One document of the workspace, as a reader outside it sees it. */
export interface WorkspaceDocument {
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  readonly title: string;
  /** Body text; for a note, without its keywords. */
  readonly text: string;
  /** Local day, `YYYY-MM-DD`, or `''` for a note. */
  readonly day: string;
  readonly properties: ReadonlyMap<string, string>;
  /** Namespaced ids this document points at. */
  readonly targets: readonly string[];
  /**
   * When the file this came from was last written, or `null` when it could not
   * be read.
   *
   * A document read from outside the application had no time of its own until a
   * feed needed one: `LAST-MODIFIED` and `DTSTAMP` are properties of the file,
   * and a consumer out on the network has no other way to ask "has anything
   * changed?" (`ADR-0037` §3, `apps/api/src/calendar/publish.ts`).
   */
  readonly modifiedAt: Date | null;
}

/**
 * A file's own modification time.
 *
 * A file that vanished between the listing and the read is not an error worth
 * raising: the caller gets its text as `''` and its time as `null`, and both
 * mean "there is nothing here to publish".
 *
 * @param path - Absolute path to the file.
 * @returns When it was last written, or `null`.
 */
const modifiedAtOf = async (path: string): Promise<Date | null> => {
  try {
    return (await stat(path)).mtime;
  } catch {
    return null;
  }
};

/** A match, ready to print or to hand to a script. */
export interface WorkspaceMatch {
  /** Namespaced id: `journal:<id>` or `note:<slug>`. */
  readonly id: string;
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug, without the namespace. */
  readonly refId: string;
  /** Note title, or the first line of an entry. */
  readonly title: string;
  /** The line that matched, or why the filter matched. */
  readonly snippet: string;
  /** Local day, `YYYY-MM-DD`, or `''`. */
  readonly day: string;
}

/**
 * Lists every `.org` file below a directory of the workspace.
 *
 * @param workspace - Workspace root.
 * @param directory - `journal` or `notes`.
 * @returns Workspace-relative paths, sorted.
 */
const listOrgFiles = async (
  workspace: string,
  directory: string,
): Promise<readonly string[]> => {
  const walk = async (from: string): Promise<readonly string[]> => {
    let entries;
    try {
      entries = await readdir(join(workspace, from), { withFileTypes: true });
    } catch {
      // A workspace without notes, or without a journal yet, is a normal
      // workspace: searching it answers with nothing.
      return [];
    }

    const found: string[] = [];
    for (const entry of entries) {
      const path = `${from}/${entry.name}`;
      if (entry.isDirectory()) {
        found.push(...(await walk(path)));
      } else if (entry.name.endsWith('.org')) {
        found.push(path);
      }
    }
    return found;
  };

  return [...(await walk(directory))].sort();
};

/** Reads every document the query engine can look at. */
export const readWorkspaceDocuments = async (
  workspace: string,
): Promise<readonly WorkspaceDocument[]> => {
  const journalPaths = await listOrgFiles(workspace, JOURNAL_DIRECTORY);
  const notePaths = await listOrgFiles(workspace, NOTE_DIRECTORY);

  const entries = await Promise.all(
    journalPaths.map(async (path) => {
      const file = join(workspace, path);
      const [text, modifiedAt] = await Promise.all([
        readFile(file, 'utf8').catch(() => ''),
        modifiedAtOf(file),
      ]);
      return readJournalEntries(text).map((entry): WorkspaceDocument => {
        const [first = ''] = entry.content.split('\n');
        return {
          kind: 'journal',
          id: entry.id,
          title: first.trim(),
          text: entry.content,
          day: entry.day,
          properties: entry.properties,
          targets: [],
          modifiedAt,
        };
      });
    }),
  );

  const notes = await Promise.all(
    notePaths.map(async (path): Promise<WorkspaceDocument | null> => {
      const file = join(workspace, path);
      const [text, modifiedAt] = await Promise.all([
        readFile(file, 'utf8').catch(() => null),
        modifiedAtOf(file),
      ]);
      if (text === null) {
        return null;
      }
      const note = parseNoteFile(path, text);
      return note === null
        ? null
        : {
            kind: 'note',
            id: note.slug,
            title: note.title,
            text: note.body,
            day: '',
            properties: readDocumentProperties(text),
            targets: [],
            modifiedAt,
          };
    }),
  );

  const documents = [
    ...entries.flat(),
    ...notes.flatMap((note) => (note === null ? [] : [note])),
  ];

  /*
   * Every note's title, so a link written as a name finds the document called
   * that even when its file is named something else (`ADR-0153`) — the same
   * lookup the application does, from the same list of documents.
   */
  const noteIdentities = documents
    .filter((document) => document.kind === 'note')
    .map((document) => ({ slug: document.id, title: document.title }));

  return documents.map((document) => ({
    ...document,
    /*
     * Both forms of a link, not only ours (`ADR-0151`): a vault written in
     * Emacs is full of `[[间隔重复]]`, and the API's index has to see the same
     * links the application's own graph does — otherwise "what points here"
     * depends on which door the question came through.
     */
    targets: extractReferencesInText(document.text, noteIdentities)
      .map((reference) => parseReference(reference))
      .filter((parsed) => parsed !== null)
      .map((parsed) => documentId(parsed.kind, parsed.id)),
  }));
};

/** Options for {@link searchWorkspace}. */
export interface SearchWorkspaceOptions {
  /** Workspace root. */
  readonly workspace: string;
  /** What to look for: words, filters, or both (`F-OE-014`). */
  readonly query: string;
  /** Maximum matches; the engine's own default when omitted. */
  readonly limit?: number;
  /** Local day, for the relative date filters; today by default. */
  readonly today?: string;
}

/**
 * Searches a workspace on disk.
 *
 * @param options - Workspace, query and limits.
 * @returns Matches in document order, with the line that explains each one.
 */
export const searchWorkspace = async (
  options: SearchWorkspaceOptions,
): Promise<readonly WorkspaceMatch[]> => {
  const documents = await readWorkspaceDocuments(options.workspace);
  if (documents.length === 0) {
    return [];
  }

  const links = buildBacklinkIndex(
    documents.map((document) => ({
      id: documentId(document.kind, document.id),
      targets: document.targets,
    })),
  );
  const byId = new Map(
    documents.map((document) => [documentId(document.kind, document.id), document]),
  );

  const indexed: readonly QueryDocument[] = documents.map((document) => {
    const id = documentId(document.kind, document.id);
    return {
      id,
      title: document.title,
      text: document.text,
      kind: document.kind,
      ...(document.day === '' ? {} : { day: document.day }),
      tags: extractTags(document.text),
      tasks: extractTasks(document.text).map((task) => ({
        done: task.done,
        due: task.deadline?.day ?? task.scheduled?.day ?? null,
      })),
      targets: document.targets,
      backlinks: links.backlinksFor(id),
      properties: document.properties,
    };
  });

  const matches = queryDocuments(
    indexed,
    options.query,
    {
      today: options.today ?? new Date().toISOString().slice(0, 10),
      ...(options.limit === undefined ? {} : { limit: options.limit }),
    },
  );

  return matches.map((match): WorkspaceMatch => {
    const document = byId.get(match.id);
    const separator = match.id.indexOf(':');
    return {
      id: match.id,
      kind: (document?.kind ?? 'journal') as ReferenceKind,
      refId: document?.id ?? match.id.slice(separator + 1),
      title: match.title,
      snippet: match.snippet,
      day: document?.day ?? '',
    };
  });
};

/** Options for {@link exportWorkspace}. */
export interface ExportWorkspaceOptions {
  /** Workspace root. */
  readonly workspace: string;
  /** What to export: a query, or `note:<slug>` for one note. */
  readonly target: string;
  /** Maximum documents; the engine's own default when omitted. */
  readonly limit?: number;
}

/**
 * What an export will render.
 *
 * Two shapes because there are two things to export, and they are genuinely
 * different: a *set* of documents (what a query matched) is rendered as one
 * document with a heading each, while one note *is* a document — its title is
 * the document's title, not a heading inside it. The command line exports a
 * note the same way the application does, from the same renderer.
 */
export type ExportSource =
  | { readonly kind: 'bundle'; readonly bundle: ExportBundle }
  | { readonly kind: 'document'; readonly document: ExportDocument };

/**
 * Collects what an export should contain.
 *
 * @param options - Workspace, target and limit.
 * @returns What to render, or `null` when there is nothing.
 */
export const exportWorkspace = async (
  options: ExportWorkspaceOptions,
): Promise<ExportSource | null> => {
  const documents = await readWorkspaceDocuments(options.workspace);
  const noteTarget = /^note:(.+)$/.exec(options.target.trim());

  if (noteTarget !== null) {
    const slug = (noteTarget[1] as string).trim();
    const note = documents.find(
      (document) => document.kind === 'note' && document.id === slug,
    );
    return note === undefined
      ? null
      : {
          kind: 'document',
          // The title takes level one, so the note's own headings move with it.
          document: { title: note.title, body: note.text, headingOffset: 1 },
        };
  }

  const matched = await searchWorkspace({
    workspace: options.workspace,
    query: options.target,
    ...(options.limit === undefined ? {} : { limit: options.limit }),
  });
  const matchedIds = new Set(matched.map((match) => match.id));
  const selected = documents.filter((document) =>
    matchedIds.has(documentId(document.kind, document.id)),
  );

  return {
    kind: 'bundle',
    bundle: {
      entries: selected
        .filter((document) => document.kind === 'journal')
        .map((document) => ({ day: document.day, content: document.text })),
      notes: selected
        .filter((document) => document.kind === 'note')
        .map((document) => ({ title: document.title, body: document.text })),
    },
  };
};
