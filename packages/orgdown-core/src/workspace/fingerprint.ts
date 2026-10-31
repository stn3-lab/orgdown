/**
 * What an outside-change watch looks at (`F-DP-005`, `ADR-0004`, `ADR-0294`).
 *
 * The watch exists to answer one question: has somebody else written this
 * folder since I last looked? Its fingerprint is therefore a stamp of the
 * user's text and nothing else — every `.org` file, wherever it lives in the
 * folder (an adopted Org folder keeps them at the root, `ADR-0293`), and never
 * anything under `.orgdown/`.
 *
 * `.orgdown/` is the application's own state: settings, the version snapshots
 * it takes before each save, caches, plugin files. Stamping it made the
 * application announce its own writes as somebody else's — opening a note
 * remembers the open tab in `.orgdown/config.json`, and the next poll called
 * that a change made elsewhere. A settings file that only this application
 * writes is not the text going stale, so it is not the watch's business.
 */

/** The directory the application keeps its own state in. */
export const OWN_DIRECTORY = '.orgdown/';

/**
 * Whether a change to this path should be compared between polls.
 *
 * @param path - Workspace-relative path.
 * @returns `true` when a change to it is a change to the user's text.
 */
export const isFingerprintSubject = (path: string): boolean =>
  path.endsWith('.org') && !path.startsWith(OWN_DIRECTORY);
