/**
 * The day and hour a workspace wants to be nudged into a review (`F-LR-003`).
 *
 * The value lives with the workspace rather than the machine: "I review on
 * Friday evening" is a habit about these notes, and it should travel with them.
 * The rules for when it fires are the feature's (`review-reminder.ts`); what a
 * stored value may look like is the settings layer's business, which is why the
 * shape is here.
 */

/** The day and hour a workspace wants to be nudged, if any. */
export interface ReviewSchedule {
  /** Day of the week, `0` is Sunday — what `Date#getDay` answers. */
  readonly weekday: number;
  /** Hour of the day, `0`–`23`, local. From this hour onward it is due. */
  readonly hour: number;
}

/**
 * Whether a stored value is a schedule we understand.
 *
 * A malformed one reads as `null` — "not asked for" — rather than being clamped
 * into something the user did not choose: a nudge that arrives on the wrong day
 * is worse than one that does not arrive.
 *
 * @param value - Raw value, e.g. from the settings file.
 * @returns `true` when it is a schedule.
 */
export const isReviewSchedule = (value: unknown): value is ReviewSchedule => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { weekday, hour } = value as Record<string, unknown>;
  return (
    typeof weekday === 'number' &&
    Number.isInteger(weekday) &&
    weekday >= 0 &&
    weekday <= 6 &&
    typeof hour === 'number' &&
    Number.isInteger(hour) &&
    hour >= 0 &&
    hour <= 23
  );
};
