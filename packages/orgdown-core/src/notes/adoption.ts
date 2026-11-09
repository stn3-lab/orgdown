/**
 * Which files a workspace's notes are (`ADR-0293`).
 *
 * A workspace this application made keeps its notes in `notes/`. A folder
 * somebody has been keeping in Emacs does not: its `.org` files stand where
 * they were written, usually at the root, often in subdirectories. Opening that
 * folder used to show an empty application and say nothing, because the
 * repositories looked in `notes/` and an absent directory is an empty list.
 *
 * So the files outside `notes/` are read from the folder itself: every `.org`
 * file that is not this application's own writing (`notes/`, `journal/`) and
 * not inside a dot-folder. They are listed alongside any notes the workspace
 * already has in `notes/`. The files are read where they are and **never
 * moved** — the workspace is the user's, and adopting it is a way of looking,
 * not a migration.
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
 * Notes in `notes/` keep the address this application writes. Org files kept
 * elsewhere are adopted into the same catalog, so a folder that contains both
 * the application's notes and an older Org tree does not hide either half.
 * When `notes/` already has a note, newly created notes continue to go there;
 * an adopted folder with no such note still creates at its root.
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

  const adopted = listing.filter(isAdoptable).sort(byDepth);
  if (kept.size === 0 && adopted.length === 0) {
    return { ...EMPTY, listing: inNotes };
  }

  const bySlug = new Map<string, string>(kept);
  const adoptedSlugs: string[] = [];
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
    adoptedSlugs.push(slug);
  }

  return {
    // A native notes directory keeps uncatalogued flat paths under `notes/`;
    // an adopted-only workspace falls back to the file's workspace-root name.
    root: kept.size > 0 ? 'notes' : 'workspace',
    /*
     * Keep the directory exactly as it is (including files no reader can show),
     * then append the logical notes-path of every adopted Org file. The wrapper
     * maps those logical paths back to the files' real locations.
     */
    listing: [...inNotes, ...adoptedSlugs.map((slug) => notePath(slug))],
    bySlug,
    paths: [...bySlug.values()],
  };
};
