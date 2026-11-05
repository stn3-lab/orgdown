/**
 * Which files a workspace's notes are (`ADR-0293`).
 *
 * A workspace this application made keeps its notes in `notes/`. A folder
 * somebody has been keeping in Emacs does not: its `.org` files stand where
 * they were written, usually at the root, often in subdirectories. Opening that
 * folder used to show an empty application and say nothing, because the
 * repositories looked in `notes/` and an absent directory is an empty list.
 *
 * So a workspace whose `notes/` holds no note of its own is read from the
 * folder itself: every `.org` file that is not this application's own writing
 * (`notes/`, `journal/`) and not inside a dot-folder. The files are read where
 * they are and **never moved** — the workspace is the user's, and adopting it
 * is a way of looking, not a migration.
 *
 * The answer is one value rather than three functions, because the callers who
 * need it (the carrier wrapper, the export, the notes repository) must all agree
 * about whether this workspace was adopted, and two of them disagreeing is a
 * workspace whose files are half visible.
 */

import { JOURNAL_DIRECTORY } from '../journal/paths.ts';
import { NOTE_DIRECTORY, NOTE_EXTENSION, notePath, parseNotePath } from './paths.ts';

/** Where this workspace keeps its notes. */
export type NoteRoot = 'notes' | 'workspace';

/** What a workspace's files say about where its notes are. */
export interface NoteCatalog {
  /**
   * `notes` when the workspace has a notes directory of its own, `workspace`
   * when it was adopted because it is an existing Org folder.
   */
  readonly root: NoteRoot;
  /**
   * The listing a notes directory would have: `notes/<slug>.org` for every
   * note. An adopted note is addressed through the same path every other
   * surface already builds (`notePath`), and the carrier maps it back to the
   * file's real path (`withAdoptedNotes`).
   */
  readonly listing: readonly string[];
  /** Slug → real workspace path, for every note. */
  readonly bySlug: ReadonlyMap<string, string>;
  /** Real workspace paths of every note, in the order they were adopted. */
  readonly paths: readonly string[];
}

/** The shape every note resolves to when there is nothing to adopt. */
const EMPTY: NoteCatalog = {
  root: 'notes',
  listing: [],
  bySlug: new Map(),
  paths: [],
};

/**
 * Whether a path may be adopted as a note.
 *
 * `.org` and nothing else: an adopted workspace also holds images, PDFs and
 * the files other programs keep beside their text, and none of them is a note.
 * This application's own two directories are excluded — `journal/` already has
 * a reader that knows what its files are, and `notes/` is where the notes are
 * when there are any — and so is anything inside a dot-folder, which is where
 * editors and tools keep their own state (`.git`, `.trash`, `.orgdown`).
 *
 * @param path - Workspace-relative path.
 * @returns `true` when the file could be read as a note.
 */
const isAdoptable = (path: string): boolean => {
  if (!path.endsWith(NOTE_EXTENSION)) {
    return false;
  }
  if (path.startsWith(`${NOTE_DIRECTORY}/`) || path.startsWith(`${JOURNAL_DIRECTORY}/`)) {
    return false;
  }
  return path.split('/').every((segment) => !segment.startsWith('.'));
};

/** The name a file would have as a note: its own, without the extension. */
const nameOf = (path: string): string => {
  const cut = path.lastIndexOf('/');
  return path.slice(cut + 1, -NOTE_EXTENSION.length);
};

/**
 * Shallower files first, then by path.
 *
 * The order is the tie-break rule: when two files want the same name, the one
 * nearer the top of the folder keeps it. It is a rule rather than a coincidence
 * so the same folder always reads the same way.
 */
const byDepth = (left: string, right: string): number => {
  const depth = left.split('/').length - right.split('/').length;
  return depth !== 0 ? depth : left.localeCompare(right);
};

/** Counts up from `-2`, the suffix every file listing uses for a second of a name. */
const withSuffix = (candidate: string, attempt: number): string => `${candidate}-${String(attempt)}`;

/**
 * Reads what a workspace's files say about its notes.
 *
 * A workspace with even one note in `notes/` is read exactly as it always was:
 * that directory is the layout this application writes and the one every path
 * in the product is built from. Only a workspace with no notes of that kind is
 * adopted, so creating the first note in an empty folder still lands in
 * `notes/`, and a folder that has never held an Org file is never guessed at.
 *
 * @param listing - Every file in the workspace, workspace-relative.
 * @returns The notes, and where they were found.
 */
export const noteCatalog = (listing: readonly string[]): NoteCatalog => {
  const inNotes = listing.filter((path) => path.startsWith(`${NOTE_DIRECTORY}/`));
  const kept = new Map<string, string>();
  for (const path of inNotes) {
    const slug = parseNotePath(path);
    if (slug !== null) {
      kept.set(slug, path);
    }
  }

  /*
   * A workspace that already has a note in `notes/` is not adopted. Mixing
   * root-level Org files into that catalog made unrelated files appear as
   * notes and made a new workspace look as if it had moved them.
   */
  if (kept.size > 0) {
    return {
      root: 'notes',
      listing: inNotes,
      bySlug: kept,
      paths: [...kept.values()],
    };
  }

  const adopted = listing.filter(isAdoptable).sort(byDepth);
  if (kept.size === 0 && adopted.length === 0) {
    return { ...EMPTY, listing: inNotes };
  }

  const bySlug = new Map<string, string>(kept);
  for (const path of adopted) {
    const name = nameOf(path);
    /*
     * Two files may share a name — `linux.org` at the root and `books/linux.org`
     * below it. A note's identity is its name and a workspace cannot hold two
     * files of one name, so the later one is addressed by the folders it sits
     * in: `books-linux`. Both stay readable, which is the point of adopting a
     * folder rather than refusing it, and neither is rewritten.
     */
    let slug = name;
    if (bySlug.has(slug)) {
      slug = path.slice(0, -NOTE_EXTENSION.length).split('/').join('-');
    }
    for (let attempt = 2; bySlug.has(slug); attempt += 1) {
      slug = withSuffix(path.slice(0, -NOTE_EXTENSION.length).split('/').join('-'), attempt);
    }
    bySlug.set(slug, path);
  }

  return {
    root: 'workspace',
    /*
     * What a notes directory would say if the adopted notes were in it — plus
     * anything the workspace does have in `notes/` that is not a note. An empty
     * or half-filled `notes/` does not stop a folder being adopted, and a file
     * left in it must not become invisible just because the notes moved out of
     * it: it is reported as unreadable, which is what it was before too.
     */
    listing: [
      ...[...bySlug.keys()].map((slug) => notePath(slug)),
      ...inNotes.filter(
        (path) =>
          parseNotePath(path) === null &&
          !/^notes\/\d{4}-\d{2}-\d{2}\//u.test(path),
      ),
    ],
    bySlug,
    paths: [...bySlug.values()],
  };
};
