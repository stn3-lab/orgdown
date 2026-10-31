import { isReportablePath } from '../workspace/unreadable.ts';

/**
 * Where notes live (`F-OE-005`, `F-CI-001` AC4).
 *
 * A note is a plain `.org` file under `notes/`, named after its title. The name
 * is the identity, which keeps the workspace browsable in a file manager — and
 * means renaming a note on disk is a rename of its reference, which is a
 * trade-off worth stating rather than discovering.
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

/**
 * Builds a note's workspace path.
 * @param slug - Note slug.
 * @returns The path.
 */
export const notePath = (slug: string): string => `${NOTE_DIRECTORY}/${slug}${NOTE_EXTENSION}`;

/**
 * Reads the slug out of a note path.
 * @param path - Workspace-relative path.
 * @returns The slug, or `null` when the path is not a note.
 */
export const parseNotePath = (path: string): string | null => {
  const match = /^notes\/(.+)\.org$/.exec(path);
  if (match === null || match[1].includes('/')) {
    return null;
  }
  return match[1];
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
