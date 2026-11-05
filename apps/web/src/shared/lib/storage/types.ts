/**
 * Storage port for the local-first workspace.
 *
 * The workspace text is the source of truth (ADR-0002), so every adapter here
 * reads and writes the same plain-text documents; only the carrier differs.
 * Application code depends on this interface rather than on a concrete
 * browser API.
 */

/** Which carrier is backing the workspace. */
export type StorageKind = 'memory' | 'directory' | 'indexeddb';

/** A flat-text file store. */
export interface StoragePort {
  /** Carrier identifier, used for status messaging. */
  readonly kind: StorageKind;
  /**
   * Whether the carrier is a real, user-owned location. Only a granted
   * directory satisfies the data-sovereignty promise; see ADR-0002 decision 4.
   */
  readonly isSovereign: boolean;
  /** Human-readable location shown in the UI, e.g. a folder name. */
  readonly label: string;
  /**
   * Reads a document.
   * @param path - File name, relative to the workspace root.
   * @returns File contents, or `null` when the file does not exist yet.
   */
  readText(path: string): Promise<string | null>;
  /**
   * Writes a document, replacing any previous contents.
   *
   * Implementations must make the replacement atomic from the reader's point of
   * view: a crash must never leave a half-written document behind.
   *
   * @param path - File name, relative to the workspace root.
   * @param text - Full file contents.
   */
  writeText(path: string, text: string): Promise<void>;
  /**
   * Reads a file that is not text.
   *
   * Attachments are bytes: a screenshot, a recording, a clip. They live beside
   * the notes and are addressed the same way, but they are never parsed, so
   * they travel as blobs (`F-CI-002`, `F-CI-005`).
   *
   * @param path - File name, relative to the workspace root.
   * @returns The contents, or `null` when the file does not exist yet.
   */
  readBytes(path: string): Promise<Blob | null>;
  /**
   * Writes a file that is not text, replacing any previous contents.
   * @param path - File name, relative to the workspace root.
   * @param blob - Contents to store.
   */
  writeBytes(path: string, blob: Blob): Promise<void>;
  /**
   * Deletes a document.
   * @param path - File name, relative to the workspace root.
   */
  remove(path: string): Promise<void>;
  /**
   * A cheap value that changes when the files change **outside** the
   * application (`F-DP-005`).
   *
   * The workspace is plain text and other programs write it: an editor, another
   * window, a syncing folder. A carrier that no other program can touch has
   * nothing to watch and does not offer this at all, which is why it is
   * optional rather than answered with a constant.
   *
   * @returns A value to compare between polls, or `null` when nothing changed.
   */
  fingerprint?(): Promise<string | null>;
  /**
   * When a file was last written, or `null` when the carrier cannot say
   * (`F-OE-005`).
   *
   * Carrier metadata, not content: it is not in the file, it is not the user's
   * knowledge, and losing it costs nothing but the ability to say "most recent"
   * (`ADR-0002`, `ADR-0020`). It is optional rather than answered with a
   * constant, because a carrier that cannot tell the truth about it should not
   * be made to invent one — and a caller that cannot get a time has to fall back
   * to ordering by name rather than by "now".
   *
   * A granted directory answers from the file system, so an edit made in
   * another program counts; a browser carrier answers with the moment it wrote
   * the file itself.
   *
   * @param path - File name, relative to the workspace root.
   * @returns Milliseconds since the epoch, or `null` when there is no answer.
   */
  modifiedAt?(path: string): Promise<number | null>;
  /**
   * Lists every file below a directory, recursively.
   *
   * Directories themselves are never returned: a workspace is a set of
   * documents, and callers that need structure derive it from the paths.
   *
   * @param directory - Directory relative to the workspace root. Omit to
   *   enumerate the whole workspace.
   * @returns Workspace-relative file paths, sorted ascending.
   */
  list(directory?: string): Promise<readonly string[]>;
  /**
   * Resolves a path written in a document to a workspace-relative path.
   *
   * A `file:` link is often relative to the document that contains it. Wrappers
   * that map a logical note path to a file elsewhere in an adopted workspace
   * implement this method so callers do not have to know about that mapping.
   *
   * @param path - Path as written in the document.
   * @param relativeTo - Workspace-relative document path, when known.
   * @returns The resolved path, or `null` when it would escape the workspace.
   */
  resolvePath?(path: string, relativeTo?: string): Promise<string | null>;
}

/** Raised when a storage adapter cannot fulfil a request. */
export class StorageError extends Error {
  /**
   * @param message - Description of the failure.
   * @param options - Standard error options, used to retain the cause.
   */
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'StorageError';
  }
}

/**
 * Rejects paths that escape the workspace root.
 *
 * @param path - Candidate workspace-relative path.
 * @throws {StorageError} If the path is empty, absolute, or contains a
 *   traversal segment.
 */
export const assertWorkspacePath = (path: string): void => {
  if (path === '') {
    throw new StorageError('Workspace path must not be empty.');
  }
  if (path.startsWith('/') || path.includes('\\')) {
    throw new StorageError(`Workspace path must be relative and use "/": "${path}".`);
  }
  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.' || segment === '..') {
      throw new StorageError(`Unsupported segment in workspace path: "${path}".`);
    }
  }
};

/**
 * Resolves a document-relative path without allowing it outside the workspace.
 *
 * `.` segments are harmless and `..` is allowed only while there is a directory
 * left to leave. The returned path is always normalized and safe to pass to a
 * carrier.
 *
 * @param path - Path as written in the document.
 * @param relativeTo - Workspace-relative document path, when known.
 * @returns The normalized workspace path, or `null` when it escapes the root.
 */
export const resolveWorkspacePath = (
  path: string,
  relativeTo?: string,
): string | null => {
  if (path === '' || path.startsWith('/') || path.includes('\\')) {
    return null;
  }

  const segments: string[] = [];
  if (relativeTo !== undefined) {
    if (relativeTo === '' || relativeTo.startsWith('/') || relativeTo.includes('\\')) {
      return null;
    }
    for (const segment of relativeTo.split('/').slice(0, -1)) {
      if (segment === '' || segment === '.' || segment === '..') {
        return null;
      }
      segments.push(segment);
    }
  }

  for (const segment of path.split('/')) {
    if (segment === '' || segment === '.') {
      continue;
    }
    if (segment === '..') {
      if (segments.length === 0) {
        return null;
      }
      segments.pop();
      continue;
    }
    segments.push(segment);
  }

  return segments.length === 0 ? null : segments.join('/');
};

/**
 * Validates a directory argument and removes any trailing separator.
 * @param directory - Candidate directory, relative to the workspace root.
 * @returns The normalised directory.
 * @throws {StorageError} If the directory is not a valid workspace path.
 */
export const normaliseWorkspaceDirectory = (directory: string): string => {
  assertWorkspacePath(directory);
  return directory.endsWith('/') ? directory.slice(0, -1) : directory;
};

/**
 * Filters workspace paths down to the files inside a directory.
 *
 * Extracted as a pure function because it is the one piece of listing logic
 * that can silently go wrong — a naive `startsWith` would let `journal/`
 * match a sibling `journal-archive/`. Both the in-memory and browser adapters
 * delegate here so they cannot disagree.
 *
 * @param paths - Candidate workspace-relative paths.
 * @param directory - Directory to scope to; omit for the whole workspace.
 * @returns Matching paths, sorted ascending.
 */
export const listPathsInDirectory = (
  paths: readonly string[],
  directory?: string,
): readonly string[] => {
  const prefix = directory === undefined ? '' : `${normaliseWorkspaceDirectory(directory)}/`;
  return paths.filter((path) => path.startsWith(prefix)).sort();
};
