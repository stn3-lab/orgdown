import {
  NOTE_DIRECTORY,
  appendBlock,
  createUndoStack,
  cutRange,
  noteBundleId,
  notePath,
  parseNoteFile,
  replaceNoteBody,
  rescheduleNoteTask,
  serializeNote,
  setNoteAudience,
  setNoteAliases,
  setNoteOutput,
  setNoteOutputBy,
  setNoteMetadata,
  setNoteStatus,
  setNoteTaskState,
  toggleNoteCheckboxOnLine,
  toggleNoteTaskKeyword,
  unreadableNoteFiles,
  type Note,
  type NoteStatus,
  type TaskState,
  type UndoStack,
  type UndoableEdit,
} from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import { createChangeSignal, type ChangeSignal } from '@/shared/lib/workspace/change-signal';

/**
 * Reads and writes standalone notes (`F-OE-005`).
 *
 * Notes are plain files under `notes/`, written through the same storage port
 * as everything else, so a workspace is one directory a user can open — not a
 * journal plus a hidden store.
 */
export interface NoteRepository {
  /** Every note, ordered by title. */
  /**
   * Every note, ordered by title.
   *
   * The body comes with it: the file has already been read and parsed to find
   * the title, and a view that shows a note as a card (cover, excerpt, tags)
   * needs what is in it. Asking again per note would read the same file twice.
   *
   * @returns The notes.
   */
  list(): Promise<readonly Note[]>;
  /**
   * Files in `notes/` no surface will show (`ADR-0188`).
   *
   * A note is `notes/<name>.org`; a `.md` somebody dropped in, or a file in a
   * subdirectory, is invisible to every view. That it is not a note is a rule;
   * leaving it unsaid is hiding a file that exists (`ADR-0002`).
   *
   * @returns Workspace-relative paths, in the order the carrier lists them.
   */
  unreadable(): Promise<readonly string[]>;
  /**
   * When each note was last written, by slug (`F-OE-005`).
   *
   * Asked for separately rather than returned by {@link list}: a carrier
   * answers this one file at a time, and a list sorted by name should not pay
   * for a stamp it never looks at. Slugs the carrier cannot answer for are
   * **absent** rather than mapped to zero — "unknown" and "written in 1970" are
   * different facts, and only one of them belongs at the bottom of a list
   * (`ADR-0020`).
   *
   * @returns Times in milliseconds since the epoch, for the notes that have one.
   */
  modifiedTimes(): Promise<ReadonlyMap<string, number>>;
  /**
   * Reads one note.
   * @param slug - Note slug.
   * @returns The note, or `null` when it does not exist.
   */
  read(slug: string): Promise<Note | null>;
  /**
   * Creates a note, choosing a path that does not overwrite an existing one.
   * @param input - Title and body.
   * @returns The stored note, including the slug that was chosen.
   */
  create(input: { readonly title: string; readonly body: string }): Promise<Note>;
  /**
   * Creates several notes as one action (`F-DP-006` US1).
   *
   * One step in the history for the whole import, like a tag rename or a batch
   * tag (`ADR-0016`): bringing twenty notes in is one decision, and taking it
   * back should not be twenty.
   *
   * `prepare` runs after the stable id has been claimed but before the note is
   * written. An import uses it to put each note's media beside that note and
   * rewrite the links with the resulting paths. Returning `undefined` keeps the
   * body as supplied.
   *
   * @param inputs - Titles and bodies, in the order they were chosen.
   * @param options - Optional per-note preparation before the batch is written.
   * @returns The notes that were written, in the same order.
   */
  createMany(
    inputs: readonly { readonly title: string; readonly body: string }[],
    options?: {
      readonly prepare?: (note: Note, index: number) => Promise<string | undefined>;
    },
  ): Promise<readonly Note[]>;
  /**
   * Replaces a note's body, keeping its title.
   * @param slug - Note slug.
   * @param body - New body.
   * @returns `true` when a note was written.
   */
  save(slug: string, body: string): Promise<boolean>;
  /**
   * Writes complete note source.
   *
   * Body saves deliberately leave the title header alone. The information
   * margin edits individual metadata lines by exact source position, including
   * lines in that header, so it needs one write path that can carry the full
   * document while still recording history and touching workspace readers.
   *
   * @param slug - Note slug.
   * @param source - Complete validated note source.
   * @returns `true` when a note was written or already matched.
   */
  saveSource(slug: string, source: string): Promise<boolean>;
  /**
   * Moves a block of one note to the end of another (`F-CI-003` US3.4).
   *
   * **Two files, one action.** The block is cut out of the note it was written
   * in and put at the foot of the other, and both writes are recorded as one
   * step — `recordAll` exists for exactly this shape, and an edit a user cannot
   * take back in one press is not an edit they asked for.
   *
   * The separation is one blank line on both sides, and one of the blank lines
   * the cut leaves behind is dropped: a file this application wrote should not
   * need tidying afterwards.
   *
   * @param from - Slug the block is written in.
   * @param range - The lines to move, inclusive.
   * @param to - Slug the block goes to.
   * @returns Whether anything was written.
   */
  moveBlock(
    from: string,
    range: { readonly from: number; readonly to: number },
    to: string,
  ): Promise<boolean>;
  /**
   * Writes how far along a note is, or clears it (`ADR-0027`).
   *
   * The state lives in the file's preamble as `#+STATUS:` — one line, one word
   * — so it travels with the document and is queryable with `prop:STATUS=…`.
   *
   * @param slug - Note slug.
   * @param status - Status to write, or `null` to say nothing.
   * @returns `true` when the file changed.
   */
  setStatus(slug: string, status: NoteStatus | null): Promise<boolean>;
  /**
   * Writes who a note is for, or clears it (`ADR-0027`).
   * @param slug - Note slug.
   * @param audience - Audience to write, or `null` to say nothing.
   * @returns `true` when the file changed.
   */
  setAudience(slug: string, audience: string | null): Promise<boolean>;
  /**
   * Writes the other names a note answers to (`#+ALIASES:`, `ADR-0196`).
   *
   * An empty list removes the keyword. The names are the user's, so nothing is
   * checked here beyond the shape a link can carry: whether a name is
   * *ambiguous* is the resolver's question, and it answers "nobody" rather than
   * picking (`ADR-0153`).
   *
   * @param slug - Note to write to.
   * @param aliases - Names, in order; `[]` removes the keyword.
   * @returns Whether the file changed.
   */
  setAliases(slug: string, aliases: readonly string[]): Promise<boolean>;
  /**
   * Writes the output a board is for, or clears it (`ADR-0132`).
   *
   * The name is the output's **title**, which the workspace already resolves to
   * a file (`noteSlug`); it lives in the preamble as `#+OUTPUT:` so it travels
   * with the board and is queryable with `prop:OUTPUT=…`.
   *
   * @param slug - Board slug.
   * @param output - Output title to write, or `null` to name none.
   * @returns `true` when the file changed.
   */
  setOutput(slug: string, output: string | null): Promise<boolean>;
  /**
   * Writes the plugin that produces a board's output, or clears it (`ADR-0141`).
   *
   * The value is a **plugin id** — a name a person can type in Emacs, kept as
   * written whether or not that plugin is installed. Absence (the line removed)
   * means the agent pass writes the note the output name resolves to.
   *
   * @param slug - Board slug.
   * @param producer - Plugin id to write, or `null` to say "no plugin produces it".
   * @returns `true` when the file changed.
   */
  setOutputBy(slug: string, producer: string | null): Promise<boolean>;
  /**
   * Adds a section to the end of a note (`F-IA-003`).
   *
   * The other half of "keep this": filing an answer where it belongs means
   * appending to the note about that subject rather than making a new file per
   * question. The section is Org text — it keeps whatever headings its author
   * gave it — and everything already in the note is left byte for byte.
   *
   * @param slug - Note slug.
   * @param section - Org text to add.
   * @returns `true` when a note was written.
   */
  append(slug: string, section: string): Promise<boolean>;
  /**
   * Deletes a note.
   * @param slug - Note slug.
   */
  remove(slug: string): Promise<void>;
  /**
   * Toggles a checkbox in the note's body (`F-TPM-001`).
   *
   * The index counts from the body, which is what the task list sees; the file
   * is edited in place, so only that one character changes.
   *
   * @param slug - Note slug.
   * @param bodyLineIndex - Zero-based line index within the body.
   * @returns `true` when a checkbox was toggled.
   */
  toggleTask(slug: string, bodyLineIndex: number): Promise<boolean>;
  /**
   * Switches a headline task in a note between TODO and DONE (`F-TPM-001`).
   * @param slug - Note slug.
   * @param bodyLineIndex - Zero-based line index within the note's body.
   * @returns `true` when the file changed.
   */
  toggleTaskKeyword(slug: string, bodyLineIndex: number): Promise<boolean>;
  /**
   * Puts a task in a note into one of the three states a board has columns for
   * (`F-TPM-003`).
   *
   * The toggles answer "the other state"; this answers "that state", which is
   * what a card dropped on a column is asking for. A document that cannot say
   * the state — a headline asked to be in progress without a second open
   * keyword declared — is left alone and reported as unchanged.
   *
   * @param slug - Note slug.
   * @param bodyLineIndex - Zero-based line index within the body.
   * @param state - State to write.
   * @returns `true` when the file changed.
   */
  setTaskState(slug: string, bodyLineIndex: number, state: TaskState): Promise<boolean>;
  /**
   * Moves a repeating task's date to its next occurrence (`F-TPM-005`).
   *
   * The third writing of a task, beside the two toggles: finishing something
   * that comes back moves the date on rather than leaving it finished, and only
   * the day in the planning timestamp changes.
   *
   * @param slug - Note slug.
   * @param bodyLineIndex - Zero-based line index of the headline within the body.
   * @param today - Local day, `YYYY-MM-DD`, that the repeat counts from.
   * @returns `true` when the file changed.
   */
  rescheduleTask(slug: string, bodyLineIndex: number, today: string): Promise<boolean>;
  /**
   * Renames a note by changing its display title (`F-OE-005`).
   *
   * A title is content, not identity. The stable note id and file path do not
   * change, so inbound references remain valid. Use {@link setMetadata} when
   * the subtitle may change at the same time.
   *
   * @param slug - Stable note id or legacy slug.
   * @param title - New display title.
   * @returns The renamed note, or `null` when there is nothing to rename.
   */
  rename(slug: string, title: string): Promise<Note | null>;
  /**
   * Writes the document's display title and subtitle without changing identity.
   *
   * @param slug - Stable note id.
   * @param metadata - New display metadata.
   * @returns The updated note, or `null` when it does not exist.
   */
  setMetadata(
    slug: string,
    metadata: { readonly title: string; readonly subtitle: string | null },
  ): Promise<Note | null>;
}

/** Options accepted by {@link createNoteRepository}. */
export interface NoteRepositoryOptions {
  /**
   * Edit history to record into.
   *
   * Injected so that a note edit and a journal edit land in the same history:
   * Cmd+Z should undo what the user just did, not what their file kind was.
   */
  readonly history?: UndoStack;
  /**
   * Change counter shared with the rest of the workspace.
   *
   * A note is part of the same graph as the journal, so editing one has to tell
   * the caches that read notes: without this, a search or a link list keeps
   * answering from the file as it was.
   */
  readonly signals?: ChangeSignal;
  /** Clock used for new stable note ids; injectable for deterministic tests. */
  readonly now?: () => Date;
}

/**
 * Creates a repository over a storage port.
 * @param storage - Workspace carrier.
 * @param options - Injectable history.
 * @returns The repository.
 */
export const createNoteRepository = (
  storage: StoragePort,
  options: NoteRepositoryOptions = {},
): NoteRepository => {
  const history = options.history ?? createUndoStack();
  const signals = options.signals ?? createChangeSignal();
  const now = options.now ?? (() => new Date());

  /**
   * Finds the next stable bundle path for one creation timestamp.
   *
   * @param createdAt - Creation time.
   * @param taken - Paths already in the notes directory.
   * @returns A logical note path whose id is free.
   */
  const nextBundlePath = (createdAt: Date, taken: ReadonlySet<string>): string => {
    for (let sequence = 1; sequence < 1000; sequence += 1) {
      const path = notePath(noteBundleId(createdAt, sequence));
      if (!taken.has(path)) {
        return path;
      }
    }
    return notePath(noteBundleId(createdAt, Date.now()));
  };

  /**
   * Times already read, reused until something writes.
   *
   * Asking a folder costs one file read per note, and the notes list asks for
   * its order again on every change: without this, saving one entry would walk
   * every note to draw a list that came out in the same order.
   */
  let readTimes: {
    readonly revision: number;
    readonly times: ReadonlyMap<string, number>;
  } | null = null;

  const readNote = async (slug: string): Promise<Note | null> => {
    const path = notePath(slug);
    const text = await storage.readText(path);
    return text === null ? null : parseNoteFile(path, text);
  };

  return {
    list: async () => {
      const paths = await storage.list(NOTE_DIRECTORY);
      const notes = await Promise.all(
        paths.map(async (path) => {
          const text = await storage.readText(path);
          return text === null ? null : parseNoteFile(path, text);
        }),
      );

      return notes
        .filter((note): note is Note => note !== null)
        .sort((left, right) => left.title.localeCompare(right.title));
    },

    read: readNote,

    unreadable: async () => unreadableNoteFiles(await storage.list(NOTE_DIRECTORY)),

    modifiedTimes: async () => {
      const times = new Map<string, number>();
      if (storage.modifiedAt === undefined) {
        // A carrier that cannot answer has nothing to say, and saying "now"
        // would put every note at the top of the list.
        return times;
      }

      // Reuse only while nothing has written, the same rule the journal's
      // snapshot follows: a write anywhere makes every time worth asking again.
      if (readTimes !== null && readTimes.revision === signals.revision) {
        return readTimes.times;
      }

      const paths = await storage.list(NOTE_DIRECTORY);
      await Promise.all(
        paths.map(async (path) => {
          const text = await storage.readText(path);
          const note = text === null ? null : parseNoteFile(path, text);
          if (note === null) {
            return;
          }

          const time = await storage.modifiedAt?.(path);
          if (time !== null && time !== undefined) {
            times.set(note.slug, time);
          }
        }),
      );

      readTimes = { revision: signals.revision, times };
      return times;
    },

    create: async ({ title, body }) => {
      const taken = new Set(await storage.list(NOTE_DIRECTORY));
      const path = nextBundlePath(now(), taken);
      // A note the application creates opens as a draft: "how far along is
      // this?" is a question every output raises, and the answer costs one line
      // (`ADR-0027`).
      const text = serializeNote({ title, body, status: 'draft' });
      await storage.writeText(path, text);
      // `null` before: undoing a creation removes the file rather than leaving
      // an empty note behind.
      history.record({ path, before: null, after: text });
      signals.touched();

      const stored = parseNoteFile(path, text);
      if (stored === null) {
        throw new Error(`Could not create note at ${path}.`);
      }
      return stored;
    },

    createMany: async (inputs, createOptions = {}) => {
      const taken = [...(await storage.list(NOTE_DIRECTORY))];
      const takenSet = new Set(taken);
      const edits: UndoableEdit[] = [];
      const written: string[] = [];
      const createdAt = now();

      for (const [index, input] of inputs.entries()) {
        /*
         * Paths are claimed as they are used, so two files whose titles are the
         * same become `note.org` and `note-2.org` rather than one overwriting
         * the other — which for an import would be a silent loss.
         */
        const path = nextBundlePath(createdAt, takenSet);
        taken.push(path);
        takenSet.add(path);
        const draft = serializeNote({
          title: input.title,
          body: input.body,
          status: 'draft',
        });
        const note = parseNoteFile(path, draft);
        if (note === null) {
          throw new Error(`Could not prepare note at ${path}.`);
        }
        const preparedBody = await createOptions.prepare?.(note, index);
        const text =
          preparedBody === undefined
            ? draft
            : serializeNote({
                title: input.title,
                body: preparedBody,
                status: 'draft',
              });
        edits.push({ path, before: null, after: text });
        written.push(path);
      }

      for (const edit of edits) {
        await storage.writeText(edit.path, edit.after ?? '');
      }
      // One action, one step: see ADR-0016.
      history.recordAll(edits);
      signals.touched();

      return written.flatMap((path, index): readonly Note[] => {
        const note = parseNoteFile(path, edits[index]?.after ?? '');
        return note === null ? [] : [note];
      });
    },

    setStatus: async (slug, status) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = setNoteStatus(text, path, status);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    setAudience: async (slug, audience) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = setNoteAudience(text, path, audience);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    setAliases: async (slug, aliases) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = setNoteAliases(text, path, aliases);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    setOutput: async (slug, output) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = setNoteOutput(text, path, output);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    setOutputBy: async (slug, producer) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = setNoteOutputBy(text, path, producer);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    moveBlock: async (from, range, to) => {
      if (from === to) {
        return false;
      }
      const fromPath = notePath(from);
      const toPath = notePath(to);
      const fromFile = await storage.readText(fromPath);
      const toFile = await storage.readText(toPath);
      if (fromFile === null || toFile === null) {
        return false;
      }

      /*
       * The range is in **body** coordinates, because that is what a caller
       * holds: the editor shows a note's body, not its `#+TITLE:` line. A file
       * is read as a file and written as one, so the two are converted once,
       * here, rather than by every caller counting the title line.
       */
      const source = parseNoteFile(fromPath, fromFile);
      const target = parseNoteFile(toPath, toFile);
      if (source === null || target === null) {
        return false;
      }

      const { text: cut, block } = cutRange(source.body, range);
      if (block.trim() === '') {
        return false;
      }
      const nextFrom = replaceNoteBody(fromFile, fromPath, cut);
      const nextTo = replaceNoteBody(toFile, toPath, appendBlock(target.body, block));
      if (nextFrom === null || nextTo === null || nextFrom === fromFile) {
        return false;
      }

      await storage.writeText(fromPath, nextFrom);
      await storage.writeText(toPath, nextTo);
      history.recordAll([
        { path: fromPath, before: fromFile, after: nextFrom },
        { path: toPath, before: toFile, after: nextTo },
      ]);
      signals.touched();
      return true;
    },

    save: async (slug, body) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = replaceNoteBody(text, path, body);
      if (next === null) {
        return false;
      }
      // An unchanged body is not a write: rewriting the file would churn its
      // timestamp for nothing.
      if (next !== text) {
        await storage.writeText(path, next);
        history.record({ path, before: text, after: next });
        signals.touched();
      }
      return true;
    },

    saveSource: async (slug, source) => {
      const path = notePath(slug);
      const before = await storage.readText(path);
      if (before === null || parseNoteFile(path, source) === null) {
        return false;
      }
      if (before !== source) {
        await storage.writeText(path, source);
        history.record({ path, before, after: source });
        signals.touched();
      }
      return true;
    },

    append: async (slug, section) => {
      const trimmed = section.trim();
      if (trimmed === '') {
        return false;
      }

      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }
      const note = parseNoteFile(path, text);
      if (note === null) {
        return false;
      }

      // One blank line between what was there and what is added, and the file
      // keeps its own ending: the note is the user's, and this only adds to it.
      const body = note.body === '' ? trimmed : `${note.body.trimEnd()}\n\n${trimmed}`;
      const next = replaceNoteBody(text, path, body);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    remove: async (slug) => {
      const path = notePath(slug);
      const before = await storage.readText(path);
      if (before === null) {
        return;
      }

      await storage.remove(path);
      history.record({ path, before, after: null });
      signals.touched();
    },

    toggleTask: async (slug, bodyLineIndex) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = toggleNoteCheckboxOnLine(text, path, bodyLineIndex);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    toggleTaskKeyword: async (slug, bodyLineIndex) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      // The same write path as a checkbox: one word changes, everything else
      // in the file is left as it was.
      const next = toggleNoteTaskKeyword(text, path, bodyLineIndex);
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    setTaskState: async (slug, bodyLineIndex, state) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = setNoteTaskState(text, path, bodyLineIndex, state);
      // `null` is "not a note"; unchanged text is "this document cannot say
      // that state", and neither is something to write.
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    rescheduleTask: async (slug, bodyLineIndex, today) => {
      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }

      const next = rescheduleNoteTask(text, path, bodyLineIndex, today);
      // No repeater, no change: a task that happens once keeps its date.
      if (next === null || next === text) {
        return false;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();
      return true;
    },

    rename: async (slug, title) => {
      const trimmed = title.trim();
      if (trimmed === '') {
        return null;
      }

      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return null;
      }

      const current = parseNoteFile(path, text);
      if (current === null) {
        return null;
      }

      const next = setNoteMetadata(text, path, {
        title: trimmed,
        subtitle: current.subtitle,
      });
      if (next === null) {
        return null;
      }

      await storage.writeText(path, next);
      history.record({ path, before: text, after: next });
      signals.touched();

      return parseNoteFile(path, next);
    },

    setMetadata: async (slug, metadata) => {
      const title = metadata.title.trim();
      if (title === '') {
        return null;
      }

      const path = notePath(slug);
      const text = await storage.readText(path);
      if (text === null) {
        return null;
      }

      const next = setNoteMetadata(text, path, {
        title,
        subtitle: metadata.subtitle?.trim() || null,
      });
      if (next === null) {
        return null;
      }
      if (next !== text) {
        await storage.writeText(path, next);
        history.record({ path, before: text, after: next });
        signals.touched();
      }
      return parseNoteFile(path, next);
    },
  };
};
