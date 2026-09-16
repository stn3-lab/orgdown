/**
 * How the note list is ordered (`F-OE-005`).
 *
 * A workspace setting like the list's layout, and kept here for the same
 * reason: it is a reading habit, so it travels with the notes rather than with
 * the browser.
 */

/** How the notes list is ordered. */
export type NotesSort = 'title' | 'recent';

/** Every order, for validation and for the control that switches between them. */
export const NOTES_SORTS: readonly NotesSort[] = ['title', 'recent'];

/**
 * Narrows a value to an order.
 * @param value - Candidate from a configuration file.
 * @returns `true` when it is one of the orders.
 */
export const isNotesSort = (value: unknown): value is NotesSort =>
  typeof value === 'string' && (NOTES_SORTS as readonly string[]).includes(value);
