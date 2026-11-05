import { isReportablePath } from '../workspace/unreadable.ts';

/**
 * Where notes live (`F-OE-005`, `F-CI-001` AC4).
 *
 * A note is a plain `.org` file under `notes/`. New notes use a stable,
 * time-based id and live in their own bundle:
 *
 * `notes/2026-11-02/20261102-143015-1/20261102-143015-1.org`
 *
 * The bundle keeps assets and references beside the document without using
 * the display title as identity. Existing flat `notes/<slug>.org` files remain
 * valid and are never migrated implicitly.
 */

/** Directory holding standalone notes. */
export const NOTE_DIRECTORY = 'notes';

/** Extension every note file has. */
export const NOTE_EXTENSION = '.org';

/** Longest slug we will generate, so a long title cannot exhaust the path limit. */
const MAX_SLUG_LENGTH = 60;

/**
 * Turns a title into a file name.
 *
 * Letters and digits of any script survive, so a Chinese title stays readable
 * instead of turning into an empty file name.
 *
 * @param title - Note title.
 * @returns A slug that is safe as a file name.
 */
export const noteSlug = (title: string): string => {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[\s/\\]+/g, '-')
    // Drop anything that is not a letter, a digit or a joining character.
    .replace(/[^\p{L}\p{N}._-]+/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+/, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/[-.]+$/, '');

  return slug === '' ? 'note' : slug;
};

/** The stable id format used for new note bundles. */
const NOTE_BUNDLE_ID_PATTERN = /^(\d{4})(\d{2})(\d{2})-\d{6}-\d+$/u;

/** The canonical bundle path for a stable note id. */
const noteBundlePathOfId = (id: string): string | null => {
  const match = NOTE_BUNDLE_ID_PATTERN.exec(id);
  if (match === null) {
    return null;
  }
  const [, year, month, day] = match;
  return `${NOTE_DIRECTORY}/${year}-${month}-${day}/${id}/${id}${NOTE_EXTENSION}`;
};

/**
 * Builds a note's canonical workspace path.
 *
 * A stable bundle id addresses its dated bundle. A legacy or adopted slug keeps
 * the flat `notes/<slug>.org` address, so existing workspaces stay readable and
 * are never migrated implicitly.
 *
 * @param slug - Stable note id or legacy slug.
 * @returns The canonical workspace path.
 */
export const notePath = (slug: string): string =>
  noteBundlePathOfId(slug) ?? `${NOTE_DIRECTORY}/${slug}${NOTE_EXTENSION}`;

/**
 * The day a stable note id was created.
 *
 * The id carries the local day so a bundle can be located without consulting a
 * database or moving the file when the title changes.
 *
 * @param id - Stable note id.
 * @returns `YYYY-MM-DD`, or `null` when the id is not a bundle id.
 */
export const noteBundleDayOfId = (id: string): string | null => {
  const match = NOTE_BUNDLE_ID_PATTERN.exec(id);
  if (match === null) {
    return null;
  }
  const [, year, month, day] = match;
  return `${year}-${month}-${day}`;
};

/**
 * The real workspace path for a new note bundle.
 *
 * @param id - Stable note id.
 * @returns The bundle's document path, or `null` for a legacy slug.
 */
export const noteBundlePath = (id: string): string | null => noteBundlePathOfId(id);

/**
 * The logical asset directory for a note.
 *
 * The storage adapter maps this to the real bundle's `assets/` directory.
 *
 * @param id - Stable note id.
 * @returns The logical asset path prefix.
 */
export const noteAssetsPath = (id: string): string => `${NOTE_DIRECTORY}/${id}/assets`;

/**
 * The logical reference directory for a note.
 *
 * @param id - Stable note id.
 * @returns The logical reference path prefix.
 */
export const noteReferencesPath = (id: string): string =>
  `${NOTE_DIRECTORY}/${id}/references`;

/**
 * Builds a stable id for a note created at a particular time.
 *
 * @param createdAt - Creation time.
 * @param sequence - One-based sequence within the same second.
 * @returns `YYYYMMDD-HHmmss-N`.
 */
export const noteBundleId = (createdAt: Date, sequence = 1): string => {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const date = `${createdAt.getFullYear()}${pad(createdAt.getMonth() + 1)}${pad(createdAt.getDate())}`;
  const time = `${pad(createdAt.getHours())}${pad(createdAt.getMinutes())}${pad(createdAt.getSeconds())}`;
  return `${date}-${time}-${Math.max(1, Math.trunc(sequence))}`;
};

/**
 * Reads the slug out of a note path.
 * @param path - Workspace-relative path.
 * @returns The slug, or `null` when the path is not a note.
 */
export const parseNotePath = (path: string): string | null => {
  const flat = /^notes\/([^/]+)\.org$/u.exec(path);
  if (flat !== null) {
    return flat[1] ?? null;
  }

  const bundle = /^notes\/(\d{4}-\d{2}-\d{2})\/([^/]+)\/([^/]+)\.org$/u.exec(path);
  if (bundle === null) {
    return null;
  }
  const [, day, directory, filename] = bundle;
  if (directory !== filename || noteBundleDayOfId(directory ?? '') !== day) {
    return null;
  }
  return directory ?? null;
};

/**
 * Files in the notes directory that no surface will show (`ADR-0188`).
 *
 * A note is `notes/<name>.org` and nothing else, so a `.md` somebody dropped in
 * — or a file in a subdirectory — is invisible to every view. That is honest
 * (it is not a note) and unacceptable to leave unsaid (the text exists).
 * Dot-files are skipped: see {@link isReportablePath}.
 *
 * @param paths - Every path the workspace's notes directory holds.
 * @returns The paths nothing in the application will show a reader.
 */
export const unreadableNoteFiles = (paths: readonly string[]): readonly string[] =>
  paths.filter(
    (path) =>
      path.startsWith(`${NOTE_DIRECTORY}/`) &&
      !/^notes\/\d{4}-\d{2}-\d{2}\/[^/]+\/(?:assets|references)\//u.test(path) &&
      isReportablePath(path) &&
      parseNotePath(path) === null,
  );

/**
 * Finds a free path for a slug.
 *
 * Two notes about the same topic is normal, and silently overwriting the first
 * one would be a data loss bug that looks like a feature.
 *
 * @param slug - Desired slug.
 * @param existingPaths - Paths already in the workspace.
 * @returns A path that is not taken.
 */
export const uniqueNotePath = (slug: string, existingPaths: readonly string[]): string => {
  const taken = new Set(existingPaths);
  const candidate = notePath(slug);
  if (!taken.has(candidate)) {
    return candidate;
  }
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const next = notePath(`${slug}-${suffix}`);
    if (!taken.has(next)) {
      return next;
    }
  }
  // Effectively unreachable, and better than looping forever.
  return notePath(`${slug}-${Date.now()}`);
};
