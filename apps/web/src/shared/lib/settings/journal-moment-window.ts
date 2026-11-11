/** The merge windows the settings surface offers, in minutes. */
export const JOURNAL_MOMENT_WINDOW_OPTIONS = [5, 10, 15, 20, 30] as const;

/** A supported merge window. */
export type JournalMomentWindowMinutes =
  (typeof JOURNAL_MOMENT_WINDOW_OPTIONS)[number];

/** Records written this close together read as one moment by default. */
export const DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES: JournalMomentWindowMinutes = 10;

/**
 * Reads the journal's moment merge window.
 *
 * A value outside the offered choices is ignored rather than clamped: silently
 * turning a corrupt setting into a different interval would make the timeline
 * group records for a reason the reader never chose.
 *
 * @param value - Raw persisted value.
 * @returns A supported window, or the default.
 */
export const parseJournalMomentWindowMinutes = (
  value: unknown,
): JournalMomentWindowMinutes =>
  typeof value === 'number' &&
  (JOURNAL_MOMENT_WINDOW_OPTIONS as readonly number[]).includes(value)
    ? (value as JournalMomentWindowMinutes)
    : DEFAULT_JOURNAL_MOMENT_WINDOW_MINUTES;
