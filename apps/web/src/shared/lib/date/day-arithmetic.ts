/**
 * Moving around the calendar in whole days and months.
 *
 * Days are strings — `YYYY-MM-DD`, the spelling the journal files, the task
 * dates and the address all use — because a date that never leaves local time is
 * a date that cannot drift by a timezone. Everything here is pure, and every
 * function that takes a day returns one.
 */

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * Reads a local day as a date at midnight.
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns The date.
 */
export const dateOf = (day: string): Date => new Date(`${day}T00:00:00`);

/**
 * Writes a date as the local day it names.
 * @param date - The date.
 * @returns `YYYY-MM-DD`.
 */
export const dayOf = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * Moves a day by whole days.
 * @param day - Local day to move from.
 * @param days - Days to add; negative moves back.
 * @returns The new day.
 */
export const addDays = (day: string, days: number): string => {
  const date = dateOf(day);
  date.setDate(date.getDate() + days);
  return dayOf(date);
};

/**
 * Whole days from one local day to another.
 *
 * Both ends are local midnights, so the answer is the number of days a reader
 * would count on a calendar rather than the number of 24-hour periods between
 * two instants — which is what every caller here means by "how long ago".
 *
 * @param from - Earlier local day, `YYYY-MM-DD`.
 * @param to - Later local day, `YYYY-MM-DD`.
 * @returns Whole days, positive when `to` is later; `0` when either value is not
 *   a day, because a distance from something unreadable is not a number.
 */
export const daysBetween = (from: string, to: string): number => {
  const start = dateOf(from);
  const end = dateOf(to);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 0;
  }
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
};

/**
 * The Monday of the week a day falls in.
 *
 * Monday because the journal's own buckets start on one (`ADR-0007`), and a
 * calendar that began on Sunday would put the same week's ends in two rows.
 *
 * @param day - Local day.
 * @returns The Monday, `YYYY-MM-DD`.
 */
export const startOfWeek = (day: string): string => {
  // `getDay` counts from Sunday; Monday is one step back from Monday.
  const weekday = (dateOf(day).getDay() + 6) % 7;
  return addDays(day, -weekday);
};

/**
 * The Monday of the week after the one a day falls in.
 * @param day - Local day.
 * @returns The next Monday, `YYYY-MM-DD`.
 */
export const startOfNextWeek = (day: string): string => addDays(startOfWeek(day), 7);

/**
 * The first day of the month a day falls in.
 * @param day - Local day.
 * @returns `YYYY-MM-01`.
 */
export const startOfMonth = (day: string): string => `${day.slice(0, 7)}-01`;

/**
 * Moves a month by whole months, keeping the day where it exists.
 * @param day - A day in the month to move from.
 * @param months - Months to add; negative moves back.
 * @returns A day in the new month.
 */
export const addMonths = (day: string, months: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  const shifted = new Date(year as number, (month as number) - 1 + months, 1);
  const lastDay = new Date(shifted.getFullYear(), shifted.getMonth() + 1, 0).getDate();
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(
    Math.min(date as number, lastDay),
  )}`;
};
