/**
 * Which sources the calendar draws (`F-OI-006`).
 *
 * The four things a day holds — plans, promises, appointments and recorded time
 * — are the calendar's "calendars": the source list can switch each on and off,
 * and the choice is kept with the workspace, because it is a way of looking at
 * *these* notes rather than a preference of the machine.
 *
 * The keys live here rather than in the calendar feature because a setting is
 * read by the settings module before any component exists; the labels and
 * colours belong to the calendar and stay there.
 */

/**
 * One source a calendar can draw.
 *
 * `imported` is the odd one and is kept last on purpose: everything above it is
 * a reading of the user's own files, and imported events are somebody else's
 * calendar passing through (`ADR-0037`). It can be switched off like any other,
 * and switching it off is the only way to make the calendar draw nothing but
 * what the workspace owns.
 */
export type CalendarSourceKey = 'planned' | 'deadline' | 'event' | 'recorded' | 'imported';

/** Every source, in the order the list shows them. */
export const CALENDAR_SOURCE_KEYS: readonly CalendarSourceKey[] = [
  'planned',
  'deadline',
  'event',
  'recorded',
  'imported',
];

/**
 * Whether a value names a source.
 * @param value - Candidate value.
 * @returns `true` when it is one of them.
 */
export const isCalendarSource = (value: unknown): value is CalendarSourceKey =>
  typeof value === 'string' && (CALENDAR_SOURCE_KEYS as readonly string[]).includes(value);

/**
 * Reads the sources a workspace says it draws.
 *
 * An entry that is not a source is dropped, and a list that saves nothing at all
 * falls back to *all* of them: a calendar that drew nothing because a
 * configuration file was hand-edited would look like a broken calendar rather
 * than like a choice.
 *
 * @param value - The raw `calendarSources` field.
 * @returns The sources to draw.
 */
export const parseCalendarSources = (value: unknown): readonly CalendarSourceKey[] => {
  if (!Array.isArray(value)) {
    return CALENDAR_SOURCE_KEYS;
  }
  const kept = value.filter(isCalendarSource);
  return kept.length === 0 ? CALENDAR_SOURCE_KEYS : kept;
};
