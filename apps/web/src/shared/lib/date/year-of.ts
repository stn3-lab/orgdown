/**
 * The year a local day falls in, as a number.
 *
 * Kept beside the other day arithmetic so nothing has to slice a string and
 * parse it again in a view.
 */

/**
 * Reads the year out of a local day.
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns The year, e.g. `2026`.
 */
export const yearOf = (day: string): number => Number(day.slice(0, 4));
