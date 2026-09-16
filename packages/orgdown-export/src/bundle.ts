/**
 * What an export contains (`F-OI-001`).
 *
 * Deliberately plain: an entry is its day and its text, a note is its title and
 * its body. The application holds richer types — an entry reference carries the
 * bucket it lives in, a note carries its slug — and those are the application's
 * business; a renderer that needed them could not be used by anything else, and
 * the command line is something else.
 */

/** One journal entry, as an exporter renders it. */
export interface ExportedEntry {
  /** Local day, `YYYY-MM-DD`. Empty entries are grouped by the caller. */
  readonly day: string;
  /** The entry's own text, without its properties. */
  readonly content: string;
}

/** One note, as an exporter renders it. */
export interface ExportedNote {
  /** Title from `#+TITLE:`, or the slug. */
  readonly title: string;
  /** Everything after the title line. */
  readonly body: string;
}

/** Everything an export contains, in the order it appears on screen. */
export interface ExportBundle {
  /** Journal entries, in the order they appear. */
  readonly entries: readonly ExportedEntry[];
  /** Notes, rendered after the entries. */
  readonly notes: readonly ExportedNote[];
}

/**
 * Reports whether there is anything to export.
 * @param bundle - What would be written.
 * @returns `true` when the document would be empty.
 */
export const isEmptyBundle = (bundle: ExportBundle): boolean =>
  bundle.entries.length === 0 && bundle.notes.length === 0;
