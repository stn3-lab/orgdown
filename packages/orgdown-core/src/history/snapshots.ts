/**
 * Snapshot history (`F-OE-012`).
 *
 * The text is the truth (`ADR-0002`), and until now the only way back was the
 * session's undo stack — which means reopening the application, or closing the
 * laptop, ended every way back. A snapshot is the same idea written down: before
 * a document is changed, what it was is kept beside the workspace, so a
 * paragraph deleted last Tuesday can be found on Wednesday.
 *
 * What is kept is deliberately boring:
 *
 * * **whole files**, not edits — a snapshot is the document as it stood, so
 *   reading one needs nothing but the text;
 * * **the last few**, not everything — every write leaving a version behind
 *   would turn a workspace into a log, and a log nobody prunes is a disk that
 *   fills up;
 * * **beside the workspace**, in `.orgdown/`, and therefore **deletable**: it is
 *   a convenience, not knowledge, and losing it costs only the way back.
 *
 * Nothing here reads or writes files: the paths, the timestamps and the pruning
 * rule are values, so a carrier can apply them and a test can check them.
 */

/** Workspace-relative directory the snapshots live in. */
export const SNAPSHOT_DIRECTORY = '.orgdown/history';

/**
 * How many versions of one file are kept.
 *
 * Twenty is a number a person can read through, and it bounds the cost of
 * history at twenty times the workspace's text — which is small next to the
 * attachments, and small enough that nobody has to think about it.
 */
export const SNAPSHOT_LIMIT = 20;

/**
 * Whether a path is a document whose history is worth keeping.
 *
 * Documents only: the journal and the notes, never the configuration, never the
 * conversation history, and never a snapshot of a snapshot. A file the user did
 * not write has no past worth showing them.
 *
 * @param path - Workspace-relative path.
 * @returns `true` when changes to it should be snapshotted.
 */
export const isSnapshotSubject = (path: string): boolean =>
  path.endsWith('.org') && !path.startsWith('.orgdown/');

/**
 * The timestamp a snapshot's name carries.
 *
 * Compact ISO 8601, with the colons left out because a file name may not carry
 * them on every platform — and in a form that sorts as text, so the newest
 * version is the last name in the folder and no metadata is needed to find it.
 *
 * @param at - Milliseconds since the epoch.
 * @returns e.g. `2026-09-14T011500Z`.
 */
export const snapshotStamp = (at: number): string =>
  new Date(at).toISOString().slice(0, 19).replace(/:/g, '').concat('Z');

/**
 * The directory one document's versions live in.
 * @param path - Workspace-relative path of the document.
 * @returns The snapshot directory.
 */
export const snapshotDirectory = (path: string): string => `${SNAPSHOT_DIRECTORY}/${path}`;

/**
 * Where a snapshot of a file is stored.
 *
 * The document's own path becomes the directory, so one file's versions are
 * together and listing them is asking for one directory.
 *
 * @param path - Workspace-relative path of the document.
 * @param at - Milliseconds since the epoch.
 * @returns The snapshot's path.
 */
export const snapshotPath = (path: string, at: number): string =>
  `${snapshotDirectory(path)}/${snapshotStamp(at)}.org`;

/**
 * Reads the timestamps out of a document's snapshot paths.
 *
 * Paths that are not snapshots of this document are ignored rather than
 * guessed at, so a stray file in the folder cannot become a version.
 *
 * @param paths - Paths below a document's snapshot directory.
 * @param path - Workspace-relative path of the document.
 * @returns Timestamps, oldest first.
 */
export const snapshotTimes = (paths: readonly string[], path: string): readonly number[] => {
  const prefix = `${SNAPSHOT_DIRECTORY}/${path}/`;

  return paths
    .filter((candidate) => candidate.startsWith(prefix) && candidate.endsWith('.org'))
    .map((candidate) => candidate.slice(prefix.length, -'.org'.length))
    .map((stamp) => {
      const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(stamp);
      if (match === null) {
        return null;
      }
      const [, year, month, day, hour, minute, second] = match;
      return Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second),
      );
    })
    .flatMap((time) => (time === null || Number.isNaN(time) ? [] : [time]))
    .sort((left, right) => left - right);
};

/**
 * Chooses the snapshots to delete.
 *
 * Oldest first, keeping the newest {@link SNAPSHOT_LIMIT}: what a user reaches
 * for is almost always the recent past, and the alternative — keeping the first
 * version of everything forever — turns a convenience into a liability.
 *
 * @param paths - Paths below a document's snapshot directory.
 * @param path - Workspace-relative path of the document.
 * @param limit - How many to keep; defaults to {@link SNAPSHOT_LIMIT}.
 * @param keep - Snapshots that are never deleted, whatever the count: a version
 *   somebody **named** is one they decided to keep (`F-OE-012` US-OE-012.1), and
 *   "you saved twenty more times, so your milestone is gone" is not a thing a
 *   program should decide on its own.
 * @returns Paths to delete, oldest first.
 */
export const snapshotsToPrune = (
  paths: readonly string[],
  path: string,
  limit: number = SNAPSHOT_LIMIT,
  keep: readonly string[] = [],
): readonly string[] => {
  const prefix = `${SNAPSHOT_DIRECTORY}/${path}/`;
  const named = new Set(keep);
  const own = paths
    .filter(
      (candidate) =>
        candidate.startsWith(prefix) &&
        candidate.endsWith('.org') &&
        !named.has(candidate),
    )
    .sort();

  return own.slice(0, Math.max(0, own.length - limit));
};

/**
 * A name somebody gave a version (`F-OE-012` US-OE-012.1).
 *
 * Automatic versions are found by their time, which is enough to *look* for
 * something and not enough to *mean* something: "初稿完成" is a fact about the
 * writing, and "01:15" is a fact about the clock.
 */
export interface VersionMark {
  /** What the version is called. Never empty — an unnamed mark is not a mark. */
  readonly name: string;
  /** What changed, in the author's words; empty when they said nothing. */
  readonly description: string;
}

/**
 * Where the name of a snapshot lives.
 *
 * A **sidecar** rather than a line inside the snapshot: a version is the
 * document as it stood, and a note claiming to be the file's own text with an
 * extra heading on top would be a lie about somebody's material (`ADR-0002`).
 * The sidecar is plain text with the name on its first line and the description
 * after it, so it can be read with `cat` like everything else here.
 *
 * @param path - Workspace-relative path of the document.
 * @param at - Milliseconds since the epoch.
 * @returns The mark's path.
 */
export const versionMarkPath = (path: string, at: number): string =>
  `${snapshotDirectory(path)}/${snapshotStamp(at)}.version`;

/**
 * The mark belonging to a snapshot file.
 *
 * Pruning works on the paths it is given, so the way to a mark has to be
 * derivable from the version it names — a snapshot and its name are one thing
 * and are deleted as one (`ADR-0022`).
 *
 * @param snapshot - Path of a snapshot file.
 * @returns The path its mark would live at.
 */
export const versionMarkOf = (snapshot: string): string =>
  snapshot.endsWith('.org')
    ? `${snapshot.slice(0, -'.org'.length)}.version`
    : `${snapshot}.version`;

/**
 * The snapshot a mark names.
 *
 * The other direction of {@link versionMarkOf}, for the one job that needs it:
 * a mark whose version somebody deleted by hand is a name for nothing, and
 * housekeeping is the only way it ever leaves.
 *
 * @param mark - Path of a mark file.
 * @returns The path of the snapshot it belongs to.
 */
export const snapshotOfMark = (mark: string): string =>
  mark.endsWith('.version')
    ? `${mark.slice(0, -'.version'.length)}.org`
    : `${mark}.org`;

/**
 * Writes a mark as text.
 *
 * @param mark - The name and the description.
 * @returns The file's contents.
 */
export const formatVersionMark = (mark: VersionMark): string =>
  `${mark.name.trim()}\n\n${mark.description.trim()}\n`;

/**
 * Reads a mark, if there is one.
 *
 * A missing file, a file with nothing on its first line, or a name that is only
 * whitespace all answer `null`: an automatic version is not a version somebody
 * named, and guessing a name for it is worse than showing the time.
 *
 * @param text - The mark's contents, or `null` when the file does not exist.
 * @returns The mark, or `null`.
 */
export const parseVersionMark = (text: string | null): VersionMark | null => {
  if (text === null) {
    return null;
  }
  const [first = '', ...rest] = text.split('\n');
  const name = first.trim();
  return name === '' ? null : { name, description: rest.join('\n').trim() };
};
